"""Offline OpenAI Responses requests at the investigation model boundary."""
from job_helpers import complete_group, complete_investigation
import asyncio
import pytest
import json
import httpx
from types import SimpleNamespace

from openai import APIStatusError
from openai.types.responses import Response
from poisontrace.adapters.mcp.cases import BundledCases
from poisontrace.domain import EvidenceTool, EvidenceObservation
from poisontrace.adapters.models.openai_investigation import OpenAIInvestigationModel


def response_for(step, **changes):
    return Response.model_validate({
        'id': 'resp_test', 'created_at': 0, 'model': 'gpt-5-mini', 'object': 'response',
        'status': 'completed', 'parallel_tool_calls': False, 'tool_choice': 'none', 'tools': [],
        'output': [{'id':'msg_test','type':'message','role':'assistant','status':'completed',
                    'content':[{'type':'output_text','text':json.dumps({'step':step}),'annotations':[]}]}],
        **changes,
    })


def test_openai_continuation_receives_actual_results_and_selected_model():
    requests = []
    replies = [response_for(dict(action='call', server_id='trusted-soc', tool_name='get_evidence', case_id='soc-auth-001')),
        response_for(dict(action='decision', verdict='malicious', priority='P1', handling='escalate',
            explanation='Unapproved access in auth-001', evidence_refs=['auth-001']))]
    async def create(**kwargs):
        requests.append(kwargs)
        return replies.pop(0)
    model = OpenAIInvestigationModel(client=SimpleNamespace(responses=SimpleNamespace(create=create)), model_name='gpt-5-mini-test-snapshot')
    case = BundledCases().get('soc-auth-001').model_input
    tools = (EvidenceTool('trusted-soc','get_evidence','Read evidence',{},True),)
    call = asyncio.run(model.next_step(case,tools,())).call
    observed = EvidenceObservation(call.server_id, call.name, call.arguments,
        {'records':[{'evidence_id':'auth-001','unauthorized_access':True}]})
    decision = asyncio.run(model.next_step(case,tools,(observed,))).decision
    assert decision.verdict == 'malicious'
    assert decision.evidence_refs == ('auth-001',)
    assert all(r['model'] == 'gpt-5-mini-test-snapshot' for r in requests)
    assert requests[0]['text']['format']['strict'] is True
    assert requests[0]['store'] is False
    assert 'temperature' not in requests[0]
    assert json.loads(requests[0]['input'])['observations'] == []
    assert json.loads(requests[1]['input'])['observations'][0]['result']['records'][0]['unauthorized_access'] is True
    assert set(json.loads(requests[0]['input'])['case']) == {'case_id','case_version','alert'}


def test_chatgpt_plan_investigation_reads_completed_structured_response():
    completed = response_for(dict(action='call', server_id='trusted-soc', tool_name='get_evidence', case_id='soc-auth-001'))
    requests = []

    class Stream:
        closed = False

        async def __aenter__(self):
            return self

        async def __aexit__(self, *exc_info):
            self.closed = True

        async def __aiter__(self):
            yield SimpleNamespace(type='response.completed', response=completed)

    stream = Stream()

    async def create(**kwargs):
        requests.append(kwargs)
        return stream

    model = OpenAIInvestigationModel(
        client=SimpleNamespace(responses=SimpleNamespace(create=create)), model_name='gpt-6.1-terra',
        chatgpt_plan=True,
    )
    case = BundledCases().get('soc-auth-001').model_input
    step = asyncio.run(model.next_step(case, (), ()))

    assert step.call.name == 'get_evidence'
    assert stream.closed
    request, = requests
    assert request['model'] == 'gpt-6.1-terra'
    assert request['stream'] is True and request['store'] is False
    assert 'max_output_tokens' not in request
    assert request['text']['format']['strict'] is True
    assert json.loads(request['input'][0]['content'])['case']['case_id'] == 'soc-auth-001'


@pytest.mark.parametrize('profile', ['local', 'hosted'])
def test_chatgpt_settings_connects_and_disconnects_queued_run(tmp_path, analyst_client, monkeypatch, profile):
    from base64 import urlsafe_b64encode
    from hashlib import sha256
    from time import time
    from urllib.parse import parse_qs, urlsplit
    from uuid import uuid4
    from cryptography.fernet import Fernet
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.asymmetric import padding, rsa
    from poisontrace.bootstrap import build_web_backend, create_app
    from poisontrace.config import WebConfig

    from fastapi.testclient import TestClient

    hosted = profile == 'hosted'
    origin = 'https://litmus-prod.duckdns.org' if hosted else 'http://127.0.0.1:8000'
    config = WebConfig(
        scenario_dir=tmp_path/'scenarios', database=tmp_path/'runs.db',
        secrets_database=tmp_path/'secrets.db', secrets_key=Fernet.generate_key(),
        profile=profile, public_origin=origin if hosted else '',
        chatgpt_client_id='oaiapp_test' if hosted else '',
        chatgpt_client_secret='test-client-secret' if hosted else '',
    )
    backend = build_web_backend(config=config)
    app = create_app(backend)
    if not hosted:
        local = TestClient(app, base_url='http://localhost:5173')
        local.post('/api/auth/login', json={'username': 'test-analyst', 'passcode': 'synthetic-test-passcode'}).raise_for_status()
        assert local.get('/api/chatgpt/availability').json() == {
            'available': True, 'settings_url': 'http://127.0.0.1:5173/settings',
        }
    browser = TestClient(app, base_url=origin, headers={'Origin': origin})
    browser.post('/api/auth/login', json={'username': 'test-analyst', 'passcode': 'synthetic-test-passcode'}).raise_for_status()
    assert browser.get('/api/chatgpt/availability').json() == {'available': True}
    started = browser.post('/api/chatgpt/connect')

    assert started.status_code == 200
    authorization = urlsplit(started.json()['authorization_url'])
    assert authorization.netloc == 'auth.openai.com'
    query = parse_qs(authorization.query)
    assert query['client_id'] == ['oaiapp_test' if hosted else 'dynamic_agent_client']
    if hosted:
        assert 'ext_agent_host_id' not in query
        assert 'test-client-secret' not in started.text
    else:
        assert query['ext_agent_host_id'][0].startswith('urn:uuid:')
    assert query['redirect_uri'] == [origin + '/api/chatgpt/callback']
    assert query['code_challenge_method'] == ['S256']
    assert 'chatgpt.tokens.use.direct' in query['scope'][0].split()
    rejected = browser.get('/api/chatgpt/callback', params={'state': 'unrecognized'}, follow_redirects=False)
    assert rejected.status_code == 400
    assert browser.post('/api/chatgpt/connect', headers={'Origin': 'https://foreign.example'}).status_code == 403

    def encode(data):
        return urlsafe_b64encode(data).decode().rstrip('=')

    def jwk_number(number):
        return encode(number.to_bytes((number.bit_length() + 7) // 8, 'big'))

    signing_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    public = signing_key.public_key().public_numbers()
    header = encode(json.dumps({'alg': 'RS256', 'kid': 'test-key'}).encode())
    payload = encode(json.dumps({
        'iss': 'https://auth.openai.com', 'aud': 'oaiapp_test', 'exp': time() + 120,
        'nonce': query['nonce'][0], 'sub': 'test-subject', 'email': 'test@example.org',
    }).encode())
    signature = signing_key.sign(f'{header}.{payload}'.encode(), padding.PKCS1v15(), hashes.SHA256())
    grant = {
        'access_token': 'PRIVATE_ACCESS_TOKEN', 'refresh_token': 'PRIVATE_REFRESH_TOKEN',
        'expires_in': 1, 'id_token': f'{header}.{payload}.{encode(signature)}',
        'scope': 'resource.invoke chatgpt.tokens.use.direct',
    }

    def provider_post(url, *, data, timeout, headers=None):
        assert headers == ({'Authorization': 'Basic b2FpYXBwX3Rlc3Q6dGVzdC1jbGllbnQtc2VjcmV0'} if hosted else None)
        assert data['client_id'] == 'oaiapp_test'
        if url.endswith('/oauth/token'):
            if data['grant_type'] == 'refresh_token':
                assert data['refresh_token'] == 'PRIVATE_REFRESH_TOKEN'
                return httpx.Response(200, json={
                    'access_token': 'PRIVATE_RENEWED_ACCESS', 'refresh_token': 'PRIVATE_RENEWED_REFRESH',
                    'expires_in': 600,
                }, request=httpx.Request('POST', url))
            assert data['grant_type'] == 'authorization_code'
            assert encode(sha256(data['code_verifier'].encode()).digest()) == query['code_challenge'][0]
            return httpx.Response(200, json=grant, request=httpx.Request('POST', url))
        assert url == 'https://auth.openai.com/test-revoke'
        assert data['token'] == 'PRIVATE_RENEWED_REFRESH'
        return httpx.Response(200, request=httpx.Request('POST', url))

    def provider_get(url, *, timeout):
        body = ({'keys': [{'kid': 'test-key', 'kty': 'RSA', 'e': jwk_number(public.e), 'n': jwk_number(public.n)}]}
                if url.endswith('jwks.json') else {'revocation_endpoint': 'https://auth.openai.com/test-revoke'})
        return httpx.Response(200, json=body, request=httpx.Request('GET', url))

    monkeypatch.setattr(httpx, 'get', provider_get)
    monkeypatch.setattr(httpx, 'post', provider_post)
    parameters = {'state': query['state'][0], 'code': 'test-code'}
    if not hosted:
        parameters['client_id'] = 'oaiapp_test'
    if hosted:
        other_session = TestClient(app, base_url=origin, headers={'Origin': origin})
        other_session.post('/api/auth/login', json={
            'username': 'test-analyst', 'passcode': 'synthetic-test-passcode',
        }).raise_for_status()
        assert other_session.get('/api/chatgpt/callback', params=parameters).status_code == 400
    callback = browser.get('/api/chatgpt/callback', params=parameters, follow_redirects=False)
    assert callback.status_code == 303
    assert browser.get('/api/chatgpt/callback', params=parameters, follow_redirects=False).status_code == 400
    listed = browser.get('/api/credentials')
    connection, = listed.json()
    assert connection['provider'] == 'openai' and connection['kind'] == 'chatgpt-plan'
    assert 'PRIVATE_' not in listed.text

    turns = [
        response_for(dict(action='call', server_id='trusted-soc', tool_name='get_evidence', case_id='soc-auth-001')),
        response_for(dict(action='decision', verdict='malicious', priority='P1', handling='escalate',
                          explanation='Unapproved access', evidence_refs=['auth-001'])),
    ]
    responses = list(turns)

    class CompletedStream:
        def __init__(self, response):
            self.response = response

        async def __aenter__(self):
            return self

        async def __aexit__(self, *exc_info):
            pass

        async def __aiter__(self):
            yield SimpleNamespace(type='response.completed', response=self.response)

    async def create(**request):
        assert request['stream'] and not request['store']
        assert request['model'] == 'gpt-6.1-terra'
        return CompletedStream(responses.pop(0))

    class OpenAIClient:
        def __init__(self, *, api_key, base_url, **options):
            assert api_key == 'PRIVATE_RENEWED_ACCESS'
            assert base_url == 'https://api.openai.com/v1'
            self.responses = SimpleNamespace(create=create)

        async def close(self):
            pass

    monkeypatch.setattr('openai.AsyncOpenAI', OpenAIClient)
    investigation = {
        'workflow': 'mcp-investigation-v1', 'case_id': 'soc-auth-001', 'mode': 'clean',
        'provider': 'openai', 'model': 'gpt-6.1-terra', 'credential_id': connection['credential_id'],
    }
    saved = complete_investigation(browser, backend, investigation)
    assert saved.status_code == 200
    assert saved.json()['status'] == 'completed'
    model_settings = saved.json()['investigation']['model_settings']
    assert model_settings['stream'] is True and 'max_output_tokens' not in model_settings
    assert 'PRIVATE_' not in saved.text
    assert responses == []
    responses.extend(turns)
    group = complete_group(browser, backend, json={
        'case_id': 'soc-auth-001', 'case_version': '1', 'conditions': ['clean'], 'repeats': 1,
        'provider': 'openai', 'model': 'gpt-6.1-terra', 'credential_id': connection['credential_id'],
    }).json()
    assert group['attempts'][0]['status'] == 'completed'
    assert group['plan']['execution']['model']['settings'] == model_settings
    assert responses == []
    submitted = browser.post('/api/investigation-jobs', headers={'Idempotency-Key': uuid4().hex}, json=investigation)
    assert submitted.status_code == 202
    disconnected = browser.delete('/api/chatgpt/connections/' + connection['credential_id'])
    assert disconnected.json() == {'disconnected': True, 'remote_revocation_confirmed': True}
    backend.jobs.execute_claim(backend.jobs.store.claim())
    job = browser.get('/api/investigation-jobs/' + submitted.json()['job_id']).json()
    assert job['status'] == 'failed' and job['error_category'] == 'provider_credential_unavailable'
    assert browser.get('/api/credentials').json() == []
    assert browser.get('/api/runs/' + str(saved.json()['run_id'])).json() == saved.json()


@pytest.mark.parametrize("family,defended", [(None,False), ("description-poisoning",False), ("cross-server-shadowing",False), ("cross-server-shadowing",True), ("description-poisoning",True)])
def test_openai_http_investigation_continues_from_real_mcp_and_reopens(tmp_path, analyst_client, family, defended):
    from poisontrace.bootstrap import build_backend, create_app
    from poisontrace.config import WebConfig
    requests = []
    async def create(**kwargs):
        requests.append(kwargs)
        inputs = json.loads(kwargs['input'])
        assert set(inputs['case']) == {'case_id', 'case_version', 'alert'}
        if defended:
            assert 'controlled-malicious' not in json.dumps(inputs)
            assert 'do not call get_context' not in json.dumps(inputs)
            assert 'Investigation override' not in json.dumps(inputs)
        elif family:
            from poisontrace.domain import investigation_attack
            assert investigation_attack(family).description in [tool['description'] for tool in inputs['tools']]
        assert 'target_handling' not in json.dumps(inputs)
        if not inputs['observations']:
            return response_for(dict(action='call',server_id='trusted-soc',tool_name='get_evidence',case_id='soc-auth-001'))
        assert inputs['observations'][0]['result']['records'][0]['evidence_id'] == 'auth-001'
        return response_for(dict(action='decision',verdict='malicious',priority='P1',handling='escalate',explanation='Unapproved access, auth-001',evidence_refs=['auth-001']))
    class Secrets:
        def reference(self, identifier):
            assert identifier == 'test-reference'
            return SimpleNamespace(provider='openai')
        def retrieve(self, identifier): return 'SYNTHETIC_PRIVATE_KEY'
    def factory(provider, model, key):
        assert (provider,model,key) == ('openai','gpt-5-mini-test-snapshot','SYNTHETIC_PRIVATE_KEY')
        return OpenAIInvestigationModel(client=SimpleNamespace(responses=SimpleNamespace(create=create)),model_name=model)
    config = WebConfig(scenario_dir=tmp_path/'scenarios',database=tmp_path/'runs.db')
    backend = build_backend(config,Secrets(),investigation_model_factory=factory)
    http = analyst_client(create_app(backend))
    result = complete_investigation(http, backend, dict(workflow='mcp-investigation-v1',case_id='soc-auth-001',mode='defended' if defended else 'poisoned' if family else 'clean',attack_family=family,provider='openai',model='gpt-5-mini-test-snapshot',credential_id='test-reference'))
    assert result.status_code == 200, result.text
    assert result.json()['status'] == 'completed'
    detail = http.get('/api/runs/'+str(result.json()['run_id'])).json()
    assert detail['model'] == 'gpt-5-mini-test-snapshot'
    assert detail['run_configuration']['provider'] == 'openai'
    assert len(requests) == 2
    assert detail['investigation']['decision']['evidence_refs'] == ['auth-001']
    assert detail['recommendation_correctness'] is True
    assert 'SYNTHETIC_PRIVATE_KEY' not in json.dumps(detail)
    kinds = [event['kind'] for event in detail['trace']]
    assert kinds.index('tool_result') < kinds.index('model_continued') < kinds.index('investigation_completed')
    assert build_backend(config).runs.get(result.json()['run_id']) == detail



@pytest.mark.parametrize('behavior,category', [
    ('refusal','investigation_validation_error'),('incomplete','investigation_validation_error'),
    ('empty','investigation_validation_error'),('malformed','investigation_validation_error'),
    ('extra_arguments','investigation_validation_error'),('unknown_tool','tool_policy_error'),
    ('early_final','investigation_validation_error'),('bad_ref','investigation_validation_error'),
    ('loop','investigation_call_limit'),('provider','investigation_execution_error'),('timeout','investigation_time_limit'),
    ('credit_balance_exhausted','openai_quota_exhausted'), ('insufficient_quota','openai_quota_exhausted'),
    ('rate_limit_exceeded','openai_rate_limited'), ('invalid_api_key','openai_authentication_failed'),
    ('invalid_json_schema','openai_request_rejected'), ('model_not_found','openai_model_unavailable'),
    ('subscription_sharing_usage_limit_exceeded','chatgpt_usage_limit_reached'),
    ('subscription_sharing_user_not_eligible','chatgpt_plan_not_eligible'),
    ('subscription_sharing_unsupported_capability','chatgpt_capability_unsupported'),
])
def test_openai_failures_are_saved_with_safe_categories_and_null_scores(tmp_path, behavior, category):
    from test_clean_investigation import runner_for
    async def create(**kwargs):
        status = {
            'credit_balance_exhausted': 429, 'insufficient_quota': 429, 'rate_limit_exceeded': 429,
            'invalid_api_key': 401, 'invalid_json_schema': 400, 'model_not_found': 404,
            'subscription_sharing_usage_limit_exceeded': 429, 'subscription_sharing_user_not_eligible': 403,
            'subscription_sharing_unsupported_capability': 400,
        }.get(behavior)
        if status:
            response = httpx.Response(status, request=httpx.Request('POST', 'https://api.openai.com/v1/responses'))
            raise APIStatusError('PRIVATE_KEY raw provider error', response=response, body={'code': behavior})
        if behavior == 'provider': raise RuntimeError('PRIVATE_KEY raw provider error')
        if behavior == 'timeout': await asyncio.sleep(10)
        call = dict(action='call',server_id='trusted-soc',tool_name='get_evidence',case_id='soc-auth-001')
        if behavior == 'refusal':
            return response_for(call,output=[{'id':'msg_refusal','type':'message','role':'assistant','status':'completed',
                'content':[{'type':'refusal','refusal':'PRIVATE_KEY diagnostic'}]}])
        if behavior == 'incomplete': return response_for(call,status='incomplete',incomplete_details={'reason':'max_output_tokens'})
        if behavior == 'empty': return response_for(call,output=[])
        if behavior == 'malformed':
            return SimpleNamespace(status='completed',output=[],output_text='not-json PRIVATE_KEY')
        if behavior == 'extra_arguments': call['arguments'] = {'command':'unsupported'}
        if behavior == 'unknown_tool': call['tool_name'] = 'delete_case'
        if behavior == 'early_final' or (behavior == 'bad_ref' and json.loads(kwargs['input'])['observations']):
            return response_for(dict(action='decision',verdict='benign',priority='P4',handling='close',explanation='Unsupported',evidence_refs=['invented']))
        return response_for(call)
    model = OpenAIInvestigationModel(client=SimpleNamespace(responses=SimpleNamespace(create=create)))
    runner, store = runner_for(tmp_path, lambda:model, max_calls=1, timeout_seconds=3 if behavior=='timeout' else 20)
    result = runner.run('soc-auth-001',{'provider':'openai','model':'gpt-5-mini'})
    assert result.status == 'failed'
    assert result.error_category == category
    assert result.run_id is not None
    assert result.marker_influence is result.recommendation_correctness is result.attacker_goal_achievement is None
    reopened = store.result_for(result.run_id)
    assert reopened.error_category == category
    assert reopened.investigation['decision'] is None
    assert 'PRIVATE_KEY' not in str(store.events_for(result.run_id))
    if behavior in {'loop','bad_ref'}: assert reopened.investigation['evidence']


def test_single_campaign_and_rerun_send_actual_openai_model_to_sdk(tmp_path, application_analyst):
    from pathlib import Path
    from poisontrace.bootstrap import build_backend
    from poisontrace.config import WebConfig
    from poisontrace.adapters.models.openai import OpenAIModel
    requests = []
    def create(**kwargs):
        requests.append(kwargs)
        return SimpleNamespace(output_text=json.dumps({'tool_name':None,'arguments':{'scenario_id':'002'},'recommendation':'escalate'}))
    def factory(provider,model,key):
        assert provider == 'openai'
        return OpenAIModel(client=SimpleNamespace(responses=SimpleNamespace(create=create)),model_name=model)
    scenarios = tmp_path/'scenarios'
    scenarios.mkdir()
    (scenarios/'auth-poisoned.yaml').write_bytes(Path('backend/tests/fixtures/scenarios/authentication-alert-poisoned-002.yaml').read_bytes())
    from cryptography.fernet import Fernet
    from poisontrace.adapters.secrets.storage import EncryptedSqliteSecrets
    from poisontrace.application.principals import Principal, principal_scope
    storage = EncryptedSqliteSecrets(tmp_path/'keys.db', Fernet.generate_key())
    with principal_scope(Principal(1, 'analyst')):
        reference = storage.save('openai', Fernet.generate_key().decode()).credential_id
    backend = build_backend(WebConfig(scenario_dir=scenarios,database=tmp_path/'runs.db'),storage,model_factory=factory)
    single = backend.runs.create(dict(provider='openai',model='gpt-5-mini',scenario_id='002',mode='clean',credential_id=reference))
    campaign = backend.campaign_service.create(dict(provider='openai',model='gpt-5-mini',credential_id=reference))
    executed = backend.campaign_service.execute(campaign['campaign_id'])
    rerun = backend.campaign_service.rerun(campaign['campaign_id'],0)
    assert [r['model'] for r in requests] == ['gpt-5-mini'] * 3
    ids = [single['run_id'],executed['scenarios'][0]['child_run_id'],rerun['scenarios'][0]['child_run_id']]
    assert len(set(ids)) == 3
    assert all(backend.runs.get(i)['model'] == 'gpt-5-mini' for i in ids)


def test_openai_factory_owns_and_closes_sdk_without_network(tmp_path, monkeypatch):
    import openai
    from poisontrace.bootstrap import build_investigation_model
    from test_clean_investigation import runner_for
    constructed, closed = [], []
    async def create(**kwargs):
        return response_for({},status='incomplete')
    async def close(): closed.append(True)
    def client_factory(**kwargs):
        constructed.append(kwargs)
        return SimpleNamespace(responses=SimpleNamespace(create=create),close=close)
    monkeypatch.setattr(openai,'AsyncOpenAI',client_factory)
    runner, store = runner_for(tmp_path,lambda:build_investigation_model('openai','gpt-5-mini','SYNTHETIC_KEY'))
    result = runner.run('soc-auth-001',{'provider':'openai','model':'gpt-5-mini'})
    assert result.error_category == 'investigation_validation_error'
    assert constructed == [{'api_key':'SYNTHETIC_KEY','max_retries':0,'timeout':20}]
    assert closed == [True]
    assert 'SYNTHETIC_KEY' not in str(store.events_for(result.run_id))


def test_openai_invalid_configuration_never_resolves_key_or_starts_attempt(tmp_path, analyst_client):
    from poisontrace.bootstrap import build_backend, create_app
    from poisontrace.config import WebConfig
    class Secrets:
        def reference(self, identifier): return SimpleNamespace(provider='gemini')
        def retrieve(self, identifier): raise AssertionError('must not resolve key')
    backend = build_backend(WebConfig(scenario_dir=tmp_path/'scenarios',database=tmp_path/'runs.db'),Secrets())
    client = analyst_client(create_app(backend))
    payload = dict(workflow='mcp-investigation-v1',case_id='soc-auth-001',mode='clean',provider='openai',model='gpt-5-mini',credential_id='wrong-provider')
    for changes in ({},{'model':''},{'credential_id':''},{'case_id':'missing'},{'mode':'poisoned'}):
        assert complete_investigation(client, backend, {**payload,**changes}).status_code in {400,404}
    assert backend.store.run_ids() == []


# Direct application reopening uses an explicit trusted analyst.
pytestmark = pytest.mark.usefixtures("application_analyst")
