from hashlib import sha256
import logging

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import RedirectResponse

from poisontrace.application.principals import CredentialNotFound


class _CallbackAccessFilter(logging.Filter):
    def filter(self, record):
        return '/api/chatgpt/callback' not in record.getMessage()


_callback_access_filter = _CallbackAccessFilter()


def _loopback_origin(request):
    port = request.url.port
    authority = f'127.0.0.1:{port}' if port is not None else '127.0.0.1'
    if request.url.scheme != 'http' or request.url.netloc != authority:
        raise HTTPException(400, 'Open PoisonTrace at http://127.0.0.1 to connect ChatGPT')
    return f'http://{authority}'


def _same_origin(request, origin):
    if request.headers.getlist('origin') != [origin]:
        raise HTTPException(403, 'A same-origin request is required')
    return origin


def _session_binding(request):
    return sha256(request.cookies["poisontrace_session"].encode()).digest()


def create_router(connections, public_origin=""):
    logging.getLogger('uvicorn.access').addFilter(_callback_access_filter)
    router = APIRouter(prefix='/api/chatgpt')

    @router.get('/availability')
    def availability(request: Request):
        if public_origin:
            return {'available': True}
        if request.url.scheme != 'http':
            return {'available': False}
        if request.url.hostname == 'localhost':
            port = f':{request.url.port}' if request.url.port is not None else ''
            return {'available': True, 'settings_url': f'http://127.0.0.1{port}/settings'}
        return {'available': request.url.hostname == '127.0.0.1'}

    @router.post('/connect')
    def connect(request: Request, credential_id: str | None = None):
        origin = _same_origin(request, public_origin or _loopback_origin(request))
        try:
            return {'authorization_url': connections.start(
                origin + '/api/chatgpt/callback', credential_id, session_binding=_session_binding(request),
            )}
        except CredentialNotFound:
            raise HTTPException(404, 'ChatGPT connection not found') from None

    @router.get('/callback')
    def callback(request: Request, state: str = '', code: str = '', client_id: str = '', error: str = ''):
        origin = public_origin or _loopback_origin(request)
        try:
            connections.complete(
                state, '' if error else code, client_id, origin + '/api/chatgpt/callback',
                session_binding=_session_binding(request),
            )
        except CredentialNotFound:
            raise HTTPException(404, 'ChatGPT connection not found') from None
        except ValueError as exc:
            raise HTTPException(400, str(exc)) from None
        return RedirectResponse('/settings', status_code=303)

    @router.delete('/connections/{credential_id}')
    def disconnect(credential_id: str, request: Request):
        _same_origin(request, public_origin or _loopback_origin(request))
        try:
            revoked = connections.disconnect(credential_id)
        except CredentialNotFound:
            raise HTTPException(404, 'ChatGPT connection not found') from None
        return {'disconnected': True, 'remote_revocation_confirmed': revoked}

    return router
