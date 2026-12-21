package com.guijian.guangxi.audit;

import com.fasterxml.jackson.annotation.JsonPropertyOrder;

/**
 * 审计记录 POJO，字段顺序与 BE-11 一致。
 * sessionId 无会话时为 null，禁止写入 token。
 */
@JsonPropertyOrder({"ts", "requestId", "sessionId", "method", "path", "status", "stage", "result", "durationMs", "model", "degraded"})
public class AuditRecord {

    private String ts;
    private String requestId;
    private String sessionId;
    private String method;
    private String path;
    private Integer status;
    private String stage;
    private String result;
    private long durationMs;
    private String model;
    private boolean degraded;

    public String getTs() {
        return ts;
    }

    public void setTs(String ts) {
        this.ts = ts;
    }

    public String getRequestId() {
        return requestId;
    }

    public void setRequestId(String requestId) {
        this.requestId = requestId;
    }

    public String getSessionId() {
        return sessionId;
    }

    public void setSessionId(String sessionId) {
        this.sessionId = sessionId;
    }

    public String getMethod() {
        return method;
    }

    public void setMethod(String method) {
        this.method = method;
    }

    public String getPath() {
        return path;
    }

    public void setPath(String path) {
        this.path = path;
    }

    public Integer getStatus() {
        return status;
    }

    public void setStatus(Integer status) {
        this.status = status;
    }

    public String getStage() {
        return stage;
    }

    public void setStage(String stage) {
        this.stage = stage;
    }

    public String getResult() {
        return result;
    }

    public void setResult(String result) {
        this.result = result;
    }

    public long getDurationMs() {
        return durationMs;
    }

    public void setDurationMs(long durationMs) {
        this.durationMs = durationMs;
    }

    public String getModel() {
        return model;
    }

    public void setModel(String model) {
        this.model = model;
    }

    public boolean isDegraded() {
        return degraded;
    }

    public void setDegraded(boolean degraded) {
        this.degraded = degraded;
    }
}
