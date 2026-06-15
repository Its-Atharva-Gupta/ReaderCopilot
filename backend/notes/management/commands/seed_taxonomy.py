from django.core.management.base import BaseCommand

from notes.models import Chapter, Subject


SEED_TAXONOMY = {
    "8": {
        "English": [
            "The Best Christmas Present in the World",
            "The Tsunami",
            "Glimpses of the Past",
            "Bepin Choudhury's Lapse of Memory",
        ],
        "Hindi": [
            "Lakh ki Chudiyan",
            "Bus ki Yatra",
            "Deewanon ki Hasti",
            "Bhagwan ke Dakiye",
        ],
        "Science": [
            "Crop Production and Management",
            "Microorganisms: Friend and Foe",
            "Synthetic Fibres and Plastics",
            "Materials: Metals and Non-Metals",
        ],
        "Social Science": [
            "How, When and Where",
            "From Trade to Territory",
            "Ruling the Countryside",
            "Tribals, Dikus and the Vision of a Golden Age",
        ],
        "Maths": [
            "Rational Numbers",
            "Linear Equations in One Variable",
            "Understanding Quadrilaterals",
            "Practical Geometry",
        ],
    },
}


class Command(BaseCommand):
    help = "Seed starter subject and chapter taxonomy for local development."

    def handle(self, *args, **options):
        created_subjects = 0
        created_chapters = 0

        for class_level, subjects in SEED_TAXONOMY.items():
            for subject_name, chapter_titles in subjects.items():
                subject, subject_created = Subject.objects.get_or_create(
                    name=subject_name,
                    class_level=class_level,
                )
                if subject_created:
                    created_subjects += 1

                for index, chapter_title in enumerate(chapter_titles, start=1):
                    _, chapter_created = Chapter.objects.get_or_create(
                        subject=subject,
                        number=index,
                        defaults={"title": chapter_title},
                    )
                    if chapter_created:
                        created_chapters += 1

        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded taxonomy. Subjects created: {created_subjects}. Chapters created: {created_chapters}."
            )
        )
