package com.thinesh.security;

import com.thinesh.domain.Session;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import java.util.Optional;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

public class SessionAuthenticationFilter extends OncePerRequestFilter {

    private final SessionService sessions;

    public SessionAuthenticationFilter(SessionService sessions) {
        this.sessions = sessions;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        String token = SessionCookie.read(request);
        if (token != null && SecurityContextHolder.getContext().getAuthentication() == null) {
            Optional<Session> session = sessions.validate(token);
            session.ifPresent(valid -> {
                UsernamePasswordAuthenticationToken authentication =
                        new UsernamePasswordAuthenticationToken("owner", null,
                                List.of(new SimpleGrantedAuthority("ROLE_OWNER")));
                authentication.setDetails(token);
                SecurityContextHolder.getContext().setAuthentication(authentication);
                sessions.touch(valid);
            });
        }
        filterChain.doFilter(request, response);
    }
}
