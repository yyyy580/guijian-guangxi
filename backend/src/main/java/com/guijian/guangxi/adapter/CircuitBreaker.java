package com.guijian.guangxi.adapter;

import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;

import org.springframework.stereotype.Component;

/**
 * LLM 分级熔断器（DA-08：60 秒内连续 3 次失败 → 熔断 30 秒 → 半开探测 1 次）。
 *
 * <p>按 model 分桶，T1 熔断不影响 T2。熔断窗口内全部拒绝，熔断到期后放行 1 次半开探测；
 * 拒绝不改变桶状态，只有探测结果才决定是否重新熔断或复位。</p>
 */
@Component
public class CircuitBreaker {

    private static final long WINDOW_MS = 60_000L;

    private static final int THRESHOLD = 3;

    private static final long OPEN_MS = 30_000L;

    private final ConcurrentHashMap<String, Bucket> buckets = new ConcurrentHashMap<>();

    /**
     * 判断本次请求是否放行：未熔断放行；熔断中全拒；熔断到期后 CAS 放行 1 个半开探测。
     */
    public boolean allowRequest(String model) {
        Bucket b = buckets.computeIfAbsent(model, k -> new Bucket());
        long now = System.currentTimeMillis();
        if (b.openUntilMs == 0) {
            return true;
        }
        if (now < b.openUntilMs) {
            return false;
        }
        return b.probing.compareAndSet(false, true);
    }

    /**
     * 只读查询：该 model 当前是否处于熔断中（窗口内拒绝阶段）。
     * 熔断到期但未探测时返回 false（已可放行）。
     */
    public boolean isOpen(String model) {
        Bucket b = buckets.get(model);
        if (b == null) {
            return false;
        }
        long now = System.currentTimeMillis();
        return b.openUntilMs > 0 && now < b.openUntilMs;
    }

    /**
     * 调用成功：清零失败计数并退出熔断/探测状态。
     */
    public void recordSuccess(String model) {
        Bucket b = buckets.computeIfAbsent(model, k -> new Bucket());
        b.failCount = 0;
        b.openUntilMs = 0;
        b.probing.set(false);
    }

    /**
     * 调用失败：60 秒窗口内累计计数，达阈值即熔断 30 秒；半开探测失败则重新熔断。
     */
    public void recordFailure(String model) {
        Bucket b = buckets.computeIfAbsent(model, k -> new Bucket());
        long now = System.currentTimeMillis();
        if (now - b.windowStartMs > WINDOW_MS) {
            b.windowStartMs = now;
            b.failCount = 1;
        } else {
            b.failCount++;
        }
        if (b.probing.get()) {
            b.openUntilMs = now + OPEN_MS;
            b.probing.set(false);
        } else if (b.failCount >= THRESHOLD) {
            b.openUntilMs = now + OPEN_MS;
        }
    }

    private static class Bucket {

        private volatile int failCount;

        private volatile long windowStartMs;

        private volatile long openUntilMs;

        private final AtomicBoolean probing = new AtomicBoolean(false);
    }
}
