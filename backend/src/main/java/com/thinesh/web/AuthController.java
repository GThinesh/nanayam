package com.thinesh.web;

import com.thinesh.config.AppProperties;
import com.thinesh.security.SessionCookie;
import com.thinesh.security.SessionService;
import com.thinesh.service.AuthService;
import com.thinesh.web.dto.Requests.ChangePasswordRequest;
import com.thinesh.web.dto.Requests.LoginRequest;
import com.thinesh.web.dto.Requests.SetupRequest;
import com.thinesh.web.dto.Responses.AuthStatus;
import com.thinesh.web.dto.Responses.Login;
import com.thinesh.web.dto.Responses.Me;
import com.thinesh.web.dto.Responses.Message;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;
    private final AppProperties properties;

    public AuthController(AuthService authService, AppProperties properties) {
        this.authService = authService;
        this.properties = properties;
    }

    @GetMapping("/status")
    public AuthStatus status() {
        return authService.status();
    }

    @PostMapping("/setup")
    public ResponseEntity<Login> setup(@Valid @RequestBody SetupRequest request,
                                       HttpServletResponse response) {
        SessionService.CreatedSession session = authService.setup(request.password());
        response.addHeader(HttpHeaders.SET_COOKIE, cookie(session).toString());
        return ResponseEntity.ok(new Login(session.expiresAt()));
    }

    @PostMapping("/login")
    public ResponseEntity<Login> login(@Valid @RequestBody LoginRequest request,
                                       HttpServletRequest httpRequest,
                                       HttpServletResponse response) {
        SessionService.CreatedSession session = authService.login(request.password(),
                httpRequest.getRemoteAddr());
        response.addHeader(HttpHeaders.SET_COOKIE, cookie(session).toString());
        return ResponseEntity.ok(new Login(session.expiresAt()));
    }

    @PostMapping("/logout")
    public ResponseEntity<Message> logout(
            @CookieValue(name = SessionCookie.NAME, required = false) String token,
            HttpServletResponse response) {
        authService.logout(token);
        response.addHeader(HttpHeaders.SET_COOKIE, SessionCookie.clear(secure()).toString());
        return ResponseEntity.ok(new Message("Logged out"));
    }

    @PostMapping("/change-password")
    public ResponseEntity<Message> changePassword(
            @CookieValue(name = SessionCookie.NAME, required = false) String token,
            @Valid @RequestBody ChangePasswordRequest request) {
        authService.changePassword(token, request.currentPassword(), request.newPassword());
        return ResponseEntity.ok(new Message("Password changed"));
    }

    @GetMapping("/me")
    public Me me() {
        return authService.me();
    }

    private ResponseCookie cookie(SessionService.CreatedSession session) {
        return SessionCookie.create(session.token(), authService.sessionDays(), secure());
    }

    private boolean secure() {
        return properties.auth().cookieSecure();
    }
}
