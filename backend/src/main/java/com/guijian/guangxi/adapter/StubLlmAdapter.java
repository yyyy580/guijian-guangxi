package com.guijian.guangxi.adapter;

import java.util.List;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/**
 * SC-11：stub 模式无网络、无 Key 条件下可用。
 *
 * <p>只返回硬编码文案，不读 Key、不联网、不读环境变量；
 * 流式、向量、多模态与工具调用均继承 {@link LlmAdapter} 的默认实现。</p>
 */
@Component
@ConditionalOnProperty(name = "app.llm.provider", havingValue = "stub", matchIfMissing = true)
public class StubLlmAdapter implements LlmAdapter {

    private static final String STUB_REPLY = "骨架就绪：这是 stub 模式下的占位回复。";

    @Override
    public String chat(List<ChatMessage> messages) {
        return STUB_REPLY;
    }
}
