package com.thinesh.web;

import static org.assertj.core.api.Assertions.assertThat;

import jakarta.servlet.FilterChain;
import java.util.concurrent.atomic.AtomicBoolean;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class SpaForwardFilterTest {

    private final SpaForwardFilter filter = new SpaForwardFilter();

    private boolean chainCalled(String method, String path) throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest(method, path);
        MockHttpServletResponse response = new MockHttpServletResponse();
        AtomicBoolean chained = new AtomicBoolean(false);
        FilterChain chain = (req, res) -> chained.set(true);
        filter.doFilter(request, response, chain);
        return chained.get();
    }

    @Test
    void forwardsClientRoutesToIndex() throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/accounts");
        MockHttpServletResponse response = new MockHttpServletResponse();
        FilterChain chain = (req, res) -> {
            throw new AssertionError("client route must not continue down the chain");
        };

        filter.doFilter(request, response, chain);

        assertThat(response.getForwardedUrl()).isEqualTo("/index.html");
    }

    @Test
    void passesApiRequestsThrough() throws Exception {
        assertThat(chainCalled("GET", "/api/accounts")).isTrue();
        assertThat(chainCalled("GET", "/api")).isTrue();
        assertThat(chainCalled("POST", "/api/transactions")).isTrue();
    }

    @Test
    void passesStaticAssetsAndRootThrough() throws Exception {
        assertThat(chainCalled("GET", "/")).isTrue();
        assertThat(chainCalled("GET", "/assets/index-abc123.js")).isTrue();
        assertThat(chainCalled("GET", "/nanayam-icon.svg")).isTrue();
        assertThat(chainCalled("GET", "/error")).isTrue();
    }
}
