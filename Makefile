# Open Sky — Vue planetarium web app + Android VR/AR shell
#
# Quick reference:
#   make help            list targets
#   make build           type-check + production web build (dist/)
#   make https           self-signed cert + build + HTTPS server on :4173
#   make android         web build + debug APK (OpenSkyVR-debug.apk)
#   make cloc            lines-of-code report
#
# Overridable variables: PORT, DEV_PORT, ANDROID_HOME, JAVA_HOME, ADB, NPM,
# GRADLE_FLAGS, CERT_DIR, MAKE_JOBS.

SHELL := /usr/bin/env bash
.DEFAULT_GOAL := help

MAKE_JOBS ?= 8
NPM ?= npm
PORT ?= 4173
DEV_PORT ?= 5173

ROOT := $(CURDIR)
DIST := $(ROOT)/dist
ANDROID_DIR := $(ROOT)/android
ANDROID_HOME ?= $(HOME)/android-sdk
export ANDROID_HOME
ADB ?= $(ANDROID_HOME)/platform-tools/adb
GRADLE_FLAGS ?= --no-daemon
APK_DEBUG := $(ANDROID_DIR)/app/build/outputs/apk/debug/app-debug.apk
APK_RELEASE := $(ANDROID_DIR)/app/build/outputs/apk/release/app-release.apk
APK_RELEASE_UNSIGNED := $(ANDROID_DIR)/app/build/outputs/apk/release/app-release-unsigned.apk
APK_OUT := $(ROOT)/OpenSkyVR-debug.apk
APK_RELEASE_OUT := $(ROOT)/OpenSkyVR-release.apk

# GitHub Pages project site (override for a custom domain / user site)
PAGES_BASE ?= /open-sky/
GIT_REMOTE ?= origin
PUSH ?= 1

CERT_DIR ?= $(ROOT)/certs
CERT_KEY := $(CERT_DIR)/server.key
CERT_CRT := $(CERT_DIR)/server.crt
export CERT_DIR

# Gradle needs a JDK with javac. Prefer JAVA_HOME when it has javac, otherwise fall
# back to a locally installed JDK (kept in sync with the dev environment).
JDK_FALLBACK ?= $(HOME)/.jdks/jdk-21.0.13.1+2
ifneq ($(wildcard $(JDK_FALLBACK)/bin/javac),)
ifeq ($(wildcard $(JAVA_HOME)/bin/javac),)
JAVA_HOME := $(JDK_FALLBACK)
endif
endif
export JAVA_HOME

NPM_DEPS := package.json $(wildcard package-lock.json)
export PORT

.PHONY: help all install dev dev-https build typecheck preview serve cert https clean \
        cloc check android android-debug android-release android-install android-lint \
        android-clean gh-pages version version-bump release-check release-notes

help:
	@echo "Open Sky — $(MAKE) targets"
	@echo ""
	@echo "  Web app"
	@echo "    make install          Install npm dependencies"
	@echo "    make dev              Vite dev server on 0.0.0.0:$(DEV_PORT) (HTTPS if certs/ exists)"
	@echo "    make dev-https        Generate a self-signed cert, then start the HTTPS dev server"
	@echo "    make build            Type-check (vue-tsc) and build dist/"
	@echo "    make typecheck        Run vue-tsc --noEmit"
	@echo "    make preview          Vite preview server on 0.0.0.0:4173"
	@echo "    make serve            Build + production server (HTTP, or HTTPS if certs/ exists)"
	@echo "    make cert             Generate certs/server.{crt,key} (self-signed, localhost + LAN IPs)"
	@echo "    make https            Generate cert, build and serve dist/ over HTTPS on :$(PORT)"
	@echo "    make cloc             Count lines of code with cloc (skips deps/build output)"
	@echo ""
	@echo "  Android app"
	@echo "    make android          Alias for android-debug"
	@echo "    make android-debug    Build web app + debug APK and copy it to ./OpenSkyVR-debug.apk"
	@echo "    make android-release  Build web app + signed release APK (./OpenSkyVR-release.apk)"
	@echo "    make android-install  Build, install and launch the debug APK via adb"
	@echo "    make android-lint     Run Android lint for the debug variant"
	@echo "    make android-clean    Clean Android Gradle build outputs"
	@echo ""
	@echo "  Publish"
	@echo "    make gh-pages         Build for GitHub Pages (base $(PAGES_BASE)), update gh-pages branch"
	@echo "                          and push to $(GIT_REMOTE) (PUSH=0 to keep local; web app only)"
	@echo ""
	@echo "  Versions & releases (see docs/RELEASING.md)"
	@echo "    make version          Show package.json version and derived Android versionCode"
	@echo "    make version-bump VERSION=x.y.z  Update package.json + package-lock.json (web + Android read it)"
	@echo "    make release-check    Validate tag/version/CHANGELOG + type-check before tagging"
	@echo "    make release-notes    Print the CHANGELOG section for the current version"
	@echo ""
	@echo "  Misc"
	@echo "    make check            typecheck + Android lint"
	@echo "    make clean            Remove dist/ and Android build outputs"
	@echo "    make all              build + android-debug"

# ---------------------------------------------------------------------------
# Web app
# ---------------------------------------------------------------------------

all: build android-debug

node_modules: $(NPM_DEPS)
	$(NPM) install
	@touch node_modules

install: node_modules

dev: node_modules
	$(NPM) run dev -- --port $(DEV_PORT)

dev-https: cert node_modules
	VITE_HTTPS=1 $(NPM) run dev -- --port $(DEV_PORT)

build: node_modules
	$(NPM) run build

typecheck: node_modules
	$(NPM) run typecheck

preview: node_modules
	$(NPM) run preview

cert:
	@CERT_DIR="$(CERT_DIR)" bash scripts/gen-cert.sh

# Production server: serves dist/ + cached proxies. server.mjs automatically uses
# certs/server.{key,crt} when present (or SSL_KEY / SSL_CERT from the environment).
serve: build
	@if [ -f "$(CERT_KEY)" ] && [ -f "$(CERT_CRT)" ]; then \
		echo "Open Sky HTTPS server (self-signed) on https://0.0.0.0:$(PORT)"; \
	else \
		echo "Open Sky HTTP server on http://0.0.0.0:$(PORT) — run 'make cert' for HTTPS"; \
	fi
	@PORT=$(PORT) node server.mjs

https: cert build
	@echo "Open Sky HTTPS server (self-signed) on https://0.0.0.0:$(PORT)"
	@PORT=$(PORT) node server.mjs

# ---------------------------------------------------------------------------
# Android app (WebView shell in android/)
# ---------------------------------------------------------------------------

android: android-debug

android-debug: build
	cd $(ANDROID_DIR) && ./gradlew assembleDebug -PskipWebBuild $(GRADLE_FLAGS)
	cp $(APK_DEBUG) $(APK_OUT)
	@echo "Debug APK: $(APK_OUT)"
	@ls -lh $(APK_OUT)

android-release: build
	cd $(ANDROID_DIR) && ./gradlew assembleRelease -PskipWebBuild $(GRADLE_FLAGS)
	@if [ -f "$(APK_RELEASE)" ]; then \
		cp "$(APK_RELEASE)" "$(APK_RELEASE_OUT)"; \
		echo "Release APK (signed): $(APK_RELEASE_OUT)"; \
		ls -lh "$(APK_RELEASE_OUT)"; \
	elif [ -f "$(APK_RELEASE_UNSIGNED)" ]; then \
		ls -lh "$(APK_RELEASE_UNSIGNED)"; \
		echo "Release APK is unsigned — add android/keystore.properties to sign it (see README)."; \
	else \
		echo "Release APK not found." >&2; exit 1; \
	fi

android-install: android-debug
	$(ADB) install -r $(APK_OUT)
	-$(ADB) shell am start -n com.opensky.vr/com.opensky.vr.MainActivity

android-lint: node_modules
	cd $(ANDROID_DIR) && ./gradlew lintDebug -PskipWebBuild $(GRADLE_FLAGS)

# Build the web app for the project-site sub-path, then publish dist/ only onto
# the gh-pages branch (and push unless PUSH=0). APKs are distributed exclusively
# as GitHub Release assets, so the Pages site never hosts APK files.
gh-pages: node_modules
	PAGES_BASE="$(PAGES_BASE)" REMOTE="$(GIT_REMOTE)" PUSH="$(PUSH)" \
		bash scripts/publish-gh-pages.sh

android-clean:
	cd $(ANDROID_DIR) && ./gradlew clean $(GRADLE_FLAGS)

# ---------------------------------------------------------------------------
# Versions & releases (GitHub Releases are published by .github/workflows/release.yml)
# ---------------------------------------------------------------------------

version:
	@node scripts/bump-version.mjs

version-bump:
	@if [ -z "$(VERSION)" ]; then \
		echo "usage: make version-bump VERSION=x.y.z" >&2; exit 1; \
	fi
	@node scripts/bump-version.mjs "$(VERSION)"

release-check: node_modules
	@bash scripts/check-version.sh
	@$(NPM) run typecheck

release-notes:
	@bash scripts/release-notes.sh "v$$(node -p "require('./package.json').version")"

check: typecheck android-lint

# ---------------------------------------------------------------------------
# Code stats + cleanup
# ---------------------------------------------------------------------------

# Like ~/vulkan-engine/Makefile: exclude dependencies, generated/web assets and
# build output, print the full cloc table and end with the total line count.
.PHONY: cloc
cloc:
	@echo "Running cloc to count lines of code..."
	@if command -v cloc >/dev/null 2>&1; then \
		report=$$(mktemp); \
		trap 'rm -f "$$report"' EXIT; \
		cloc --exclude-dir=node_modules,dist,certs,logs,build,generated,assets,.gradle,.git \
			--exclude-ext=log,lock,md,txt,csv,py,svg,map,json,sh . | tee "$$report"; \
		loc=$$(awk '/^SUM:/ {print $$NF}' "$$report"); \
		if [ -n "$$loc" ]; then \
			echo ""; \
			echo "Total lines of code: $$loc"; \
		fi; \
	else \
		echo "cloc not found on PATH. Install it (e.g. sudo apt install cloc) to get a detailed LOC report."; \
	fi

clean:
	rm -rf $(DIST) $(ANDROID_DIR)/app/build $(ANDROID_DIR)/build $(ANDROID_DIR)/.gradle logs
	@echo "Cleaned dist/ and Android build outputs (certs/ kept for HTTPS)."
