from django.contrib import admin
from django.conf import settings
from django.urls import include, path, re_path
from django.views.static import serve

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/users/", include("users.urls")),
    path("api/notes/", include("notes.urls")),
    path("api/social/", include("social.urls")),
    path("api/leaderboard/", include("leaderboard.urls")),
    path("api/analytics/", include("analytics.urls")),
]


def serve_media_with_cors(request, path, **kwargs):
    response = serve(request, path, document_root=settings.MEDIA_ROOT, **kwargs)
    origin = request.headers.get("Origin")
    if origin and origin in settings.CORS_ALLOWED_ORIGINS:
        response["Access-Control-Allow-Origin"] = origin
        response["Vary"] = "Origin"
    return response


if settings.DEBUG:
    urlpatterns += [
        re_path(r"^media/(?P<path>.*)$", serve_media_with_cors),
    ]
