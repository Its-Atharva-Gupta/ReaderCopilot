from rest_framework import serializers

from .models import Chapter, Note, Subject


class ChapterSerializer(serializers.ModelSerializer):
    class Meta:
        model = Chapter
        fields = ["id", "number", "title"]


class SubjectSerializer(serializers.ModelSerializer):
    chapters = ChapterSerializer(many=True, read_only=True)

    class Meta:
        model = Subject
        fields = ["id", "name", "class_level", "chapters"]


class NoteSerializer(serializers.ModelSerializer):
    uploader_id = serializers.IntegerField(source="uploader.id", read_only=True)
    chapter_id = serializers.IntegerField(source="chapter.id", read_only=True)
    subject_id = serializers.IntegerField(source="chapter.subject.id", read_only=True)
    uploader_name = serializers.CharField(source="uploader.display_name", read_only=True)
    chapter_title = serializers.CharField(source="chapter.title", read_only=True)
    subject_name = serializers.CharField(source="chapter.subject.name", read_only=True)
    class_level = serializers.CharField(source="chapter.subject.class_level", read_only=True)
    net_score = serializers.SerializerMethodField()

    class Meta:
        model = Note
        fields = [
            "id",
            "title",
            "description",
            "image_urls",
            "pdf_url",
            "uploader_id",
            "chapter_id",
            "subject_id",
            "is_teacher_verified",
            "like_count",
            "dislike_count",
            "net_score",
            "uploader_name",
            "chapter_title",
            "subject_name",
            "class_level",
            "created_at",
        ]
        read_only_fields = [
            "pdf_url",
            "is_teacher_verified",
            "like_count",
            "dislike_count",
            "created_at",
        ]

    def get_net_score(self, obj):
        return obj.net_score()


class NoteCreateSerializer(serializers.ModelSerializer):
    chapter_id = serializers.PrimaryKeyRelatedField(
        queryset=Chapter.objects.all(),
        source="chapter",
        write_only=True,
    )

    def validate(self, attrs):
        attrs = super().validate(attrs)
        request = self.context.get("request")
        chapter = attrs.get("chapter")

        if not request or not chapter or not getattr(request, "user", None):
            return attrs

        existing_verified_note = (
            Note.objects.select_related("uploader")
            .filter(chapter=chapter, is_teacher_verified=True)
            .first()
        )

        if existing_verified_note:
            raise serializers.ValidationError(
                {
                    "chapter_id": (
                        "A teacher-verified note already exists for this chapter. "
                        "This topic is locked for new uploads."
                    )
                }
            )

        return attrs

    class Meta:
        model = Note
        fields = ["chapter_id", "title", "description", "image_urls"]
