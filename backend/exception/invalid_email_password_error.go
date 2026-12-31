package exception

type InvalidEmailPasswordError struct {
	Message string
}

func NewInvalidEmailPasswordError(message string) InvalidEmailPasswordError {
	return InvalidEmailPasswordError{Message: message}
}

func (e InvalidEmailPasswordError) Error() string {
	return e.Message
}
