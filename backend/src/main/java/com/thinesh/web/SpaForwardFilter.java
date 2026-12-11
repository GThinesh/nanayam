package com.thinesh.web;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Serves the React SPA from the same Spring Boot application. Requests for
 * client routes have no file extension and are not API calls, so they are
 * forwarded to index.html for React Router to handle. Static assets and API
 * calls continue down the chain.
 */
@Component
public class SpaForwardFilter extends OncePerRequestFilter {

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        if (isClientRoute(request.getMethod(), request.getRequestURI())) {
            request.getRequestDispatcher("/index.html").forward(request, response);
            return;
        }
        chain.doFilter(request, response);
    }

    static boolean isClientRoute(String method, String path) {
        return "GET".equals(method)
                && !path.equals("/")
                && !path.equals("/error")
                && !path.equals("/api")
                && !path.startsWith("/api/")
                && !path.contains(".");
    }
}
