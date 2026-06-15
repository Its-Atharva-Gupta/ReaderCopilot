from rest_framework.authentication import BaseAuthentication
from rest_framework.exceptions import AuthenticationFailed

from .firebase import verify_firebase_token
from .models import AppUser


class FirebaseAuthentication(BaseAuthentication):
    def authenticate(self, request):
        auth_header = request.headers.get("Authorization", "")
        if not auth_header.startswith("Bearer "):
            return None

        id_token = auth_header.split("Bearer ", 1)[1]
        if not id_token:
            raise AuthenticationFailed("Missing Firebase token.")

        try:
            decoded = verify_firebase_token(id_token)
        except Exception as exc:
            raise AuthenticationFailed("Invalid or expired Firebase token.") from exc

        uid = decoded["uid"]
        try:
            user = AppUser.objects.get(firebase_uid=uid)
        except AppUser.DoesNotExist as exc:
            raise AuthenticationFailed("User is not registered.") from exc

        return (user, None)

    def authenticate_header(self, request):
        return "Bearer"
