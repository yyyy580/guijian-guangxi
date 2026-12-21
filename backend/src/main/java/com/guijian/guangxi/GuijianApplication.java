package com.guijian.guangxi;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.FilterType;

@SpringBootApplication
@ComponentScan(
        basePackages = "com.guijian.guangxi",
        excludeFilters = @ComponentScan.Filter(
                type = FilterType.REGEX,
                pattern = "com\\.guijian\\.guangxi\\.legacy\\..*"
        )
)
public class GuijianApplication {

    public static void main(String[] args) {
        // 部分家庭/校园网络无 IPv6 路由，而 CDN 的 AAAA 记录排在 IPv4 之前，
        // Java 默认双栈优先 IPv6 会报 "Network is unreachable: getsockopt"。
        // 强制 IPv4 优先（须在首次网络调用前设置；启动脚本层 JAVA_TOOL_OPTIONS 已同款双保险）。
        if (System.getProperty("java.net.preferIPv4Stack") == null) {
            System.setProperty("java.net.preferIPv4Stack", "true");
        }
        SpringApplication.run(GuijianApplication.class, args);
    }
}
