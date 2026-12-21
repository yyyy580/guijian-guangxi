package com.guijian.guangxi.adapter;

/**
 * LLM 调用异常：携带「是否可重试」标志，供上层路由/Service 判断降级策略。
 * retryable=true：5xx / 429 / 网络错误 / 超时 / 中断，重试可能成功；
 * retryable=false：401 / 403 / 其他 4xx / 配置错误 / 响应格式错误，重试无意义。
 */
public class LlmException extends RuntimeException {

    private final boolean retryable;

    public LlmException(String message, boolean retryable) {
        super(message);
        this.retryable = retryable;
    }

    public LlmException(String message, boolean retryable, Throwable cause) {
        super(message, cause);
        this.retryable = retryable;
    }

    public boolean isRetryable() {
        return retryable;
    }
}
