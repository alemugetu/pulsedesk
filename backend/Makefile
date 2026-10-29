.PHONY: help venv lint format test check

help:
	@echo "PulseDesk Backend Developer Commands:"
	@echo "  make lint    - Run ruff, black --check, isort --check, and mypy"
	@echo "  make format  - Auto-format code with isort, black, and ruff --fix"
	@echo "  make test    - Run Django test suite with testing settings"
	@echo "  make check   - Run Django system check and migration check"

lint:
	./lint.sh

format:
	./lint.sh --fix

test:
	venv/bin/python manage.py test --settings=config.settings.testing

check:
	venv/bin/python manage.py check --settings=config.settings.testing
	venv/bin/python manage.py makemigrations --check --dry-run --settings=config.settings.testing
