package com.guijian.guangxi.adapter;

import java.util.List;

/**
 * 对话消息——与供应商无关的极简结构，由各适配器自行序列化。
 * 支持工具调用（function calling）三种角色扩展：assistant 携带 toolCalls、tool 角色回填结果。
 */
public record ChatMessage(String role, String content, List<ToolCall> toolCalls, String toolCallId) {

    /** 工具调用描述（模型侧） */
    public record ToolCall(String id, String name, String arguments) {
    }

    /** 兼容旧调用：普通消息（无工具字段） */
    public ChatMessage(String role, String content) {
        this(role, content, null, null);
    }

    public static ChatMessage system(String content) {
        return new ChatMessage("system", content);
    }

    public static ChatMessage user(String content) {
        return new ChatMessage("user", content);
    }

    public static ChatMessage assistant(String content) {
        return new ChatMessage("assistant", content);
    }

    /** assistant 消息携带工具调用请求（回填对话历史用） */
    public static ChatMessage assistantToolCalls(List<ToolCall> calls) {
        return new ChatMessage("assistant", "", List.copyOf(calls), null);
    }

    /** tool 角色消息：工具执行结果回填 */
    public static ChatMessage tool(String toolCallId, String content) {
        return new ChatMessage("tool", content, null, toolCallId);
    }
}
