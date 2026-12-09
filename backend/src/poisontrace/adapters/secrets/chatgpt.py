from base64 import standard_b64encode, urlsafe_b64decode, urlsafe_b64encode
from dataclasses import dataclass
from hashlib import sha256
import json
from secrets import token_urlsafe
import sqlite3
from threading import Lock
from time import time
from urllib.parse import quote_plus, urlencode
from uuid import uuid4

import httpx
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import padding, rsa

from poisontrace.application.principals import CredentialNotFound, require_analyst_owner
from poisontrace.domain import ModelProviderError


ISSUER = 'https://auth.openai.com'
RESOURCE = 'https://api.openai.com/v1'
TOKEN_ENDPOINT = ISSUER + '/api/accounts/oauth/token'
PROVIDER = 'chatgpt-plan'
PERMISSIONS = {'resource.invoke', 'chatgpt.tokens.use.direct'}


@dataclass(frozen=True)
class _SignIn:
    owner: int
    nonce: str
    verifier: str
    redirect_uri: str
    expires_at: float
    credential_id: str | None
    client_id: str
    subject: str | None
    session_binding: bytes


def _decode(value):
    return urlsafe_b64decode(value + '=' * (-len(value) % 4))


def _identity(token, client_id, nonce):
    header, payload, signature = token.split('.')
    header_data = json.loads(_decode(header))
    if header_data['alg'] != 'RS256':
        raise ValueError('Unsupported OpenAI signature')
    response = httpx.get(ISSUER + '/.well-known/jwks.json', timeout=8)
    response.raise_for_status()
    key = next(key for key in response.json()['keys'] if key['kid'] == header_data['kid'] and key['kty'] == 'RSA')
    public_key = rsa.RSAPublicNumbers(*(int.from_bytes(_decode(key[field]), 'big') for field in ('e', 'n'))).public_key()
    public_key.verify(_decode(signature), f'{header}.{payload}'.encode(), padding.PKCS1v15(), hashes.SHA256())
    claims = json.loads(_decode(payload))
    if (claims['iss'] != ISSUER or claims['aud'] not in (client_id, [client_id])
            or claims['exp'] <= time() or claims['nonce'] != nonce or not claims['sub']):
        raise ValueError('Invalid OpenAI identity')
    return claims


class ChatGPTConnections:
    def __init__(self, secrets, *, client_id="", client_secret=""):
        self.secrets = secrets
        self.pending = {}
        self.lock = Lock()
        self.client_id = client_id
        self._client_headers = {}
        if client_id:
            credentials = f"{quote_plus(client_id)}:{quote_plus(client_secret)}"
            authorization = standard_b64encode(credentials.encode()).decode()
            self._client_headers = {"headers": {"Authorization": f"Basic {authorization}"}}
            return
        with sqlite3.connect(secrets.database) as database:
            database.execute('CREATE TABLE IF NOT EXISTS chatgpt_host (id TEXT PRIMARY KEY CHECK(id = \'local\'), host TEXT NOT NULL)')
            database.execute('INSERT OR IGNORE INTO chatgpt_host VALUES (?, ?)', ('local', uuid4().urn))
            self.host_id = database.execute('SELECT host FROM chatgpt_host WHERE id = ?', ('local',)).fetchone()[0]

    def _exchange(self, **parameters):
        response = httpx.post(
            TOKEN_ENDPOINT, data={**parameters, 'resource': RESOURCE}, timeout=8, **self._client_headers,
        )
        response.raise_for_status()
        return response.json()

    def start(self, redirect_uri, credential_id=None, *, session_binding):
        owner = require_analyst_owner()
        state, nonce, verifier = (token_urlsafe(32) for _ in range(3))
        account = {}
        if credential_id:
            if self.secrets.reference(credential_id).provider != PROVIDER:
                raise CredentialNotFound()
            account = json.loads(self.secrets.retrieve(credential_id))
        client_id = self.client_id or account.get('client_id', 'dynamic_agent_client')
        with self.lock:
            self.pending = {key: attempt for key, attempt in self.pending.items()
                            if attempt.owner != owner and attempt.expires_at > time()}
            self.pending[state] = _SignIn(owner, nonce, verifier, redirect_uri, time() + 600,
                                          credential_id, client_id, account.get('subject'), session_binding)
        parameters = {
            'client_id': client_id,
            'response_type': 'code', 'redirect_uri': redirect_uri,
            'scope': 'openid profile email offline_access resource.invoke chatgpt.tokens.use.direct',
            'resource': RESOURCE, 'state': state, 'nonce': nonce, 'code_challenge_method': 'S256',
            'code_challenge': urlsafe_b64encode(sha256(verifier.encode()).digest()).decode().rstrip('='),
        }
        if not self.client_id:
            parameters['ext_agent_host_id'] = self.host_id
            if not account:
                parameters['agent_name_hint'] = 'PoisonTrace'
        if account.get('client_id') == client_id and account.get('id_token'):
            parameters['id_token_hint'] = account['id_token']
        return ISSUER + '/api/accounts/authorize?' + urlencode(parameters)

    def complete(self, state, code, client_id, redirect_uri, *, session_binding):
        owner = require_analyst_owner()
        with self.lock:
            attempt = self.pending.get(state)
            if (not attempt or attempt.owner != owner or attempt.expires_at <= time()
                    or attempt.redirect_uri != redirect_uri or attempt.session_binding != session_binding):
                raise ValueError('Invalid or expired ChatGPT sign-in')
            del self.pending[state]
        if self.client_id or attempt.credential_id:
            if client_id and client_id != attempt.client_id:
                raise ValueError('ChatGPT returned a different registration')
            client_id = attempt.client_id
        if not code or not client_id or client_id == 'dynamic_agent_client':
            raise ValueError('ChatGPT sign-in was not completed')
        try:
            tokens = self._exchange(grant_type='authorization_code', client_id=client_id, code=code,
                               code_verifier=attempt.verifier, redirect_uri=redirect_uri)
            claims = _identity(tokens['id_token'], client_id, attempt.nonce)
            if attempt.subject and claims['sub'] != attempt.subject:
                raise ValueError('A different ChatGPT account signed in')
            if not PERMISSIONS.issubset(tokens['scope'].split()):
                raise ValueError('ChatGPT plan permission was not granted')
            if not tokens['access_token'] or not tokens['refresh_token']:
                raise ValueError('Incomplete ChatGPT credentials')
            record = dict(
                client_id=client_id, subject=claims['sub'], access_token=tokens['access_token'],
                refresh_token=tokens['refresh_token'], expires_at=time() + int(tokens['expires_in']),
                id_token=tokens['id_token'],
            )
        except (httpx.HTTPError, InvalidSignature, ValueError, TypeError, KeyError, StopIteration):
            raise ValueError('Could not authorize ChatGPT plan usage') from None
        label = claims.get('email') if isinstance(claims.get('email'), str) else 'ChatGPT'
        if attempt.credential_id:
            return self.secrets.replace(attempt.credential_id, PROVIDER, json.dumps(record), label)
        return self.secrets.save(PROVIDER, json.dumps(record), label)

    def access_token(self, credential_id):
        original = self.secrets.retrieve(credential_id)
        record = json.loads(original)
        if self.client_id and record['client_id'] != self.client_id:
            raise ModelProviderError('chatgpt_reconnect_required')
        if record['expires_at'] > time() + 30:
            return record['access_token']
        reference = self.secrets.reference(credential_id)
        try:
            tokens = self._exchange(grant_type='refresh_token', client_id=record['client_id'],
                               refresh_token=record['refresh_token'])
            if 'scope' in tokens and not PERMISSIONS.issubset(tokens['scope'].split()):
                raise ValueError('ChatGPT plan permission was removed')
            record.update(access_token=tokens['access_token'],
                          refresh_token=tokens.get('refresh_token') or record['refresh_token'],
                          expires_at=time() + int(tokens['expires_in']))
        except (httpx.HTTPError, ValueError, TypeError, KeyError):
            raise ModelProviderError('chatgpt_reconnect_required') from None
        try:
            self.secrets.replace(credential_id, PROVIDER, json.dumps(record), reference.label, expected_secret=original)
        except CredentialNotFound:
            raise ModelProviderError('chatgpt_connection_changed') from None
        return record['access_token']

    def disconnect(self, credential_id):
        if self.secrets.reference(credential_id).provider != PROVIDER:
            raise CredentialNotFound()
        record = json.loads(self.secrets.retrieve(credential_id))
        self.secrets.revoke(credential_id)
        try:
            discovery = httpx.get(ISSUER + '/.well-known/openid-configuration', timeout=8)
            discovery.raise_for_status()
            endpoint = discovery.json()['revocation_endpoint']
            if (not endpoint.startswith(ISSUER + '/')
                    or (self.client_id and record['client_id'] != self.client_id)):
                return False
            response = httpx.post(endpoint, data={
                'token': record['refresh_token'], 'token_type_hint': 'refresh_token', 'client_id': record['client_id'],
            }, timeout=8, **self._client_headers)
            return response.status_code == 200
        except (httpx.HTTPError, ValueError, TypeError, KeyError):
            return False
