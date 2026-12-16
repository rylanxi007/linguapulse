"""统一错误模型与异常处理：保证任何错误都返回统一信封。"""

from __future__ import annotations

import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger("app.errors")


class ApiError(Exception):
    """业务异常：携带 HTTP 状态码与契约错误码。"""

    def __init__(self, status_code: int, code: int, message: str) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message


def error_body(code: int, message: str) -> dict:
    return {"code": code, "message": message, "data": None}


_HTTP_CODE_MAP = {
    400: 40001,
    401: 40101,
    403: 40301,
    404: 40401,
    409: 40901,
}


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def _api_error_handler(_request: Request, exc: ApiError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content=error_body(exc.code, exc.message),
        )

    @app.exception_handler(RequestValidationError)
    async def _validation_handler(
        _request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        first = exc.errors()[0] if exc.errors() else None
        if first:
            location = ".".join(
                str(part) for part in first.get("loc", ()) if part not in ("body", "query")
            )
            detail = first.get("msg", "参数不合法")
            message = (
                f"请求参数校验失败：{location} {detail}" if location
                else f"请求参数校验失败：{detail}"
            )
        else:
            message = "请求参数校验失败"
        return JSONResponse(status_code=400, content=error_body(40001, message))

    @app.exception_handler(StarletteHTTPException)
    async def _http_error_handler(
        _request: Request, exc: StarletteHTTPException
    ) -> JSONResponse:
        status = exc.status_code
        code = _HTTP_CODE_MAP.get(status, 40001 if status < 500 else 50001)
        detail = exc.detail if isinstance(exc.detail, str) else "请求失败"
        if status == 404:
            detail = detail if detail != "Not Found" else "资源不存在"
        return JSONResponse(status_code=status, content=error_body(code, detail))

    @app.exception_handler(Exception)
    async def _unhandled_handler(request: Request, exc: Exception) -> JSONResponse:
        logger.exception("Unhandled error on %s %s: %s", request.method, request.url.path, exc)
        return JSONResponse(
            status_code=500,
            content=error_body(50001, "服务器内部错误，请稍后重试"),
        )
