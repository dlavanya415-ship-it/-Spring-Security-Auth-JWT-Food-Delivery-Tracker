package com.foodtracker.security;

public class ApiErrorException extends RuntimeException {

    private final int status;
    private final String errorCode;

    public ApiErrorException(int status, String errorCode, String message) {
        super(message);
        this.status = status;
        this.errorCode = errorCode;
    }

    public int getStatus() {
        return status;
    }

    public String getErrorCode() {
        return errorCode;
    }
}
