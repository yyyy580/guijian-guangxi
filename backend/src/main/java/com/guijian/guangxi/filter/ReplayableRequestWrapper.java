package com.guijian.guangxi.filter;

import jakarta.servlet.ReadListener;
import jakarta.servlet.ServletInputStream;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;

/**
 * 可回放请求包装：把已读出的 body 缓存起来，每次 {@link #getInputStream()} 都从头返回，
 * 修复 {@code ContentCachingRequestWrapper} 只缓存不回放、导致下游 Controller 读不到 body 的问题。
 */
public class ReplayableRequestWrapper extends HttpServletRequestWrapper {

    private final byte[] cachedBody;

    public ReplayableRequestWrapper(HttpServletRequest request, byte[] cachedBody) {
        super(request);
        this.cachedBody = cachedBody;
    }

    @Override
    public ServletInputStream getInputStream() throws IOException {
        return new ServletInputStream() {

            private int position;

            @Override
            public boolean isFinished() {
                return position >= cachedBody.length;
            }

            @Override
            public boolean isReady() {
                return true;
            }

            @Override
            public void setReadListener(ReadListener readListener) {
                // 同步场景，无需异步回调
            }

            @Override
            public int read() {
                return position >= cachedBody.length ? -1 : cachedBody[position++] & 0xFF;
            }

            @Override
            public int read(byte[] buffer, int offset, int length) {
                if (position >= cachedBody.length) {
                    return -1;
                }
                int count = Math.min(length, cachedBody.length - position);
                System.arraycopy(cachedBody, position, buffer, offset, count);
                position += count;
                return count;
            }
        };
    }

    @Override
    public BufferedReader getReader() throws IOException {
        return new BufferedReader(new InputStreamReader(getInputStream(), getCharacterEncoding()));
    }

    @Override
    public int getContentLength() {
        return cachedBody.length;
    }

    @Override
    public long getContentLengthLong() {
        return cachedBody.length;
    }

    @Override
    public String getCharacterEncoding() {
        String encoding = super.getCharacterEncoding();
        return encoding != null ? encoding : StandardCharsets.UTF_8.name();
    }
}
