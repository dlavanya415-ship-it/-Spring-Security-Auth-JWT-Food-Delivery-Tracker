package com.foodtracker.api;

import com.foodtracker.api.dto.DeliveryDtos.LoginRequest;
import com.foodtracker.api.dto.DeliveryDtos.LoginResponse;
import com.foodtracker.config.TrackerProperties;
import com.foodtracker.security.ApiErrorException;
import com.foodtracker.security.JwtTokenService;
import com.foodtracker.security.JwtTokenService.IssuedToken;
import com.foodtracker.security.Role;
import com.foodtracker.security.UserDirectory;
import com.foodtracker.security.UserDirectory.UserAccount;
import com.foodtracker.service.InputValidationService;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    private final TrackerProperties props;
    private final UserDirectory userDirectory;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenService jwtTokenService;
    private final InputValidationService validator;

    public AuthController(
            TrackerProperties props,
            UserDirectory userDirectory,
            PasswordEncoder passwordEncoder,
            JwtTokenService jwtTokenService,
            InputValidationService validator
    ) {
        this.props = props;
        this.userDirectory = userDirectory;
        this.passwordEncoder = passwordEncoder;
        this.jwtTokenService = jwtTokenService;
        this.validator = validator;
    }

    @PostMapping("/login")
    public LoginResponse login(@RequestBody LoginRequest request) {
        if (!props.getAuth().isDevLoginEnabled()) {
            throw new ApiErrorException(403, "AUTH_LOGIN_DISABLED", "Local login endpoint is disabled");
        }
        String username = validator.requireNonBlankField(request.username(), "username", 80);
        String password = validator.requireNonBlankField(request.password(), "password", 128);

        UserAccount account = userDirectory.findByUsername(username)
                .orElseThrow(() -> new ApiErrorException(401, "INVALID_CREDENTIALS", "Invalid username or password"));

        if (!passwordEncoder.matches(password, account.passwordHash())) {
            throw new ApiErrorException(401, "INVALID_CREDENTIALS", "Invalid username or password");
        }

        IssuedToken issued = jwtTokenService.issueToken(
                account.username(),
                account.roles(),
                account.customerId(),
                account.courierId()
        );

        return new LoginResponse(
                issued.token(),
                "Bearer",
                issued.issuedAt(),
                issued.expiresAt(),
                account.username(),
                account.roles().stream().map(Role::name).sorted().toList()
        );
    }
}
