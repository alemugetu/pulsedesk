.PHONY: help lint format test pre-commit-install pre-commit-run

help:
	@echo "PulseDesk Developer Commands:"
	@echo "  make lint               - Run backend lint and quality checks"
	@echo "  make format             - Auto-format backend code"
	@echo "  make pre-commit-install - Install git pre-commit hooks"
	@echo "  make pre-commit-run     - Run pre-commit hooks across all files"
	@echo "  make test-backend       - Run backend tests"

lint:
	cd backend && ./lint.sh

format:
	cd backend && ./lint.sh --fix

pre-commit-install:
	backend/venv/bin/pre-commit install

pre-commit-run:
	backend/venv/bin/pre-commit run --all-files

test-backend:
	cd backend && venv/bin/python manage.py test --settings=config.settings.testing
