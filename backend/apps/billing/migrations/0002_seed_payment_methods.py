"""Data migration to seed default Ethiopian payment methods and gateways."""

from django.db import migrations


def seed_payment_methods(apps, schema_editor):
    PaymentMethodConfig = apps.get_model("billing", "PaymentMethodConfig")

    defaults = [
        {
            "code": "chapa",
            "name": "Chapa Online Payment Gateway",
            "method_type": "CHAPA",
            "account_name": "PulseDesk Technologies PLC",
            "account_number": "MERCHANT-CHAPA-01",
            "instructions": "Instant online card and Telebirr processing powered by Chapa.",
            "is_active": True,
            "display_order": 1,
            "metadata": {"provider": "chapa", "supports_cards": True, "supports_telebirr": True},
        },
        {
            "code": "telebirr",
            "name": "Telebirr Merchant",
            "method_type": "TELEBIRR",
            "account_name": "PulseDesk Technologies PLC",
            "account_number": "0911000000",
            "instructions": "Send transfer to Telebirr Merchant account 0911000000. Include your transaction reference in the remark.",
            "is_active": True,
            "display_order": 2,
            "metadata": {"merchant_id": "0911000000", "short_code": "123456"},
        },
        {
            "code": "cbe",
            "name": "Commercial Bank of Ethiopia (CBE)",
            "method_type": "BANK_TRANSFER",
            "account_name": "PulseDesk Technologies PLC",
            "account_number": "1000123456789",
            "instructions": "Transfer via CBE Birr or deposit directly to CBE account 1000123456789. Enter your transaction reference as deposit reason.",
            "is_active": True,
            "display_order": 3,
            "metadata": {"bank_code": "CBE", "swift": "CBETETAA"},
        },
        {
            "code": "awash",
            "name": "Awash Bank",
            "method_type": "BANK_TRANSFER",
            "account_name": "PulseDesk Technologies PLC",
            "account_number": "01320123456789",
            "instructions": "Transfer via Awash Birr or deposit to Awash Bank account 01320123456789.",
            "is_active": True,
            "display_order": 4,
            "metadata": {"bank_code": "AWASH"},
        },
        {
            "code": "abyssinia",
            "name": "Bank of Abyssinia",
            "method_type": "BANK_TRANSFER",
            "account_name": "PulseDesk Technologies PLC",
            "account_number": "88765432",
            "instructions": "Transfer via BOA Mobile or deposit to Bank of Abyssinia account 88765432.",
            "is_active": True,
            "display_order": 5,
            "metadata": {"bank_code": "BOA"},
        },
    ]

    for item in defaults:
        PaymentMethodConfig.objects.get_or_create(
            code=item["code"],
            defaults=item,
        )


def reverse_seed(apps, schema_editor):
    PaymentMethodConfig = apps.get_model("billing", "PaymentMethodConfig")
    PaymentMethodConfig.objects.filter(
        code__in=["chapa", "telebirr", "cbe", "awash", "abyssinia"]
    ).delete()


class Migration(migrations.Migration):

    dependencies = [
        ("billing", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(seed_payment_methods, reverse_seed),
    ]
