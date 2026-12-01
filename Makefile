.PHONY: data fetch publish all clean-data serve

fetch:
	bash scripts/01_fetch_raw.sh

data:
	python3 scripts/02_clean_facilities.py
	python3 scripts/03_companies.py
	python3 scripts/04_us_growth.py
	python3 scripts/05_energy_projection.py
	python3 scripts/06_waste.py
	$(MAKE) publish

# The site is served from web/, so it carries its own copy of exactly the
# files the charts fetch. Everything else in data/processed/ is evidence for
# the process book and is not shipped to the browser.
publish:
	cp data/processed/companies_top25.csv        web/data/
	cp data/processed/companies_merge_audit.csv  web/data/
	cp data/processed/us_state_growth.csv        web/data/
	cp data/processed/us_pipeline_sites.csv      web/data/
	cp data/processed/us_growth_meta.json        web/data/
	cp data/processed/dc_energy_projection.csv   web/data/
	cp data/processed/dc_energy_meta.json        web/data/
	cp data/processed/google_dc_waste.csv        web/data/
	cp data/processed/google_dc_waste_meta.json  web/data/
	cp data/raw/us-states-10m.json               web/data/

all: fetch data

clean-data:
	rm -rf data/processed

serve:
	cd web && python3 -m http.server 8316
