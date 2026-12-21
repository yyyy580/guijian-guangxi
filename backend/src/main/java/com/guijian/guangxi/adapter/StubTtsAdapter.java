package com.guijian.guangxi.adapter;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/**
 * SC-11：stub 模式不提供语音合成，直接抛 UnsupportedOperationException，
 * 由 TtsController 捕获后按 EXT-04 返回 DegradedEnvelope（code=TTS_UNAVAILABLE）。
 */
@Component
@ConditionalOnProperty(name = "app.tts.provider", havingValue = "stub", matchIfMissing = true)
public class StubTtsAdapter implements TtsAdapter {

    @Override
    public byte[] synthesizeSpeech(String text) {
        throw new UnsupportedOperationException("stub 模式不提供语音合成，由前端 speechSynthesis 降级");
    }

    @Override
    public byte[] synthesize(String text) {
        return synthesizeSpeech(text);
    }
}
