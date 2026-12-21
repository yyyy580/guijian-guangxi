package com.guijian.guangxi.adapter;

/**
 * 语音合成适配器——AI 讲解员的声音出口。
 * 供应商涨价/停服时仅需新增或切换实现类（application.yml: app.tts.provider）。
 */
public interface TtsAdapter {

    /**
     * 语音合成，返回 audio/wav 字节；不支持时抛 UnsupportedOperationException，
     * 由调用方捕获后按 EXT-04 走 DegradedEnvelope（code=TTS_UNAVAILABLE）。
     */
    default byte[] synthesizeSpeech(String text) {
        return synthesize(text);
    }

    /** 旧入口：legacy 调用方（AiController）仍在用，新代码请用 {@link #synthesizeSpeech(String)}。 */
    byte[] synthesize(String text);
}
