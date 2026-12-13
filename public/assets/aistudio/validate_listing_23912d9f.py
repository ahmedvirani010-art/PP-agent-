#!/usr/bin/env python3
"""Validate Etsy listing constraints from a JSON file or stdin.

Optional policy_checks, delivery and media fields are demonstrated in tests/sample_valid.json.
valid means structural checks only; publish_ready also requires supplied readiness assertions.
Exit 1 on structural errors or identified policy issues; unknown facts remain warnings.

Expected JSON:
{
  "title": "...",
  "description": "...",
  "tags": ["tag 1", ..., "tag 13"]
}
"""

import argparse
import json
import re
import sys
from pathlib import Path

TITLE_MAX = 140
TAG_COUNT = 13
TAG_MAX = 20

RISKY_CLAIMS = [
    r"\bscience of reading aligned\b",
    r"\borton[- ]gillingham\b",
    r"\bdyslexia[- ]friendly\b",
    r"\bguaranteed\b",
    r"\bmaster(?:y|ed|s)?\b",
]


def normalized(text: str) -> str:
    return re.sub(r"\s+", " ", text.strip().lower())


SUPPORTED = {'.bmp', '.doc', '.gif', '.jpeg', '.jpg', '.mobi', '.mov', '.mp3', '.mpeg', '.pdf', '.png', '.psp', '.rtf', '.stl', '.txt', '.zip', '.epub', '.ibook'}


def check_readiness(data, errors, warnings):
    """Check supplied assertions, not product provenance or legal eligibility."""
    checks = data.get('policy_checks', {})
    unresolved, issues = [], []
    if not isinstance(checks, dict):
        errors.append('policy_checks must be an object.')
        checks = {}
    for field in ('seller_original', 'item_uses_ai', 'functional_instructions',
                  'instructions_generated_by_ai', 'individual_human_input',
                  'ai_prompt_bundle', 'actual_content_preview'):
        value = checks.get(field)
        if value is not True and value is not False and value is not None:
            errors.append(f'policy_checks.{field} must be true, false or null.')
    for field in ('seller_original', 'item_uses_ai', 'functional_instructions',
                  'individual_human_input', 'ai_prompt_bundle', 'actual_content_preview'):
        if checks.get(field) is not True and checks.get(field) is not False:
            unresolved.append(field)
    for field, message in (
        ('seller_original', 'Seller authorship/original design not established.'),
        ('individual_human_input', 'Entirely bot-generated content lacks individual human input.'),
        ('actual_content_preview', 'Visual digital download lacks an actual-content preview.')):
        if checks.get(field) is False:
            issues.append(message)
    if checks.get('ai_prompt_bundle') is True:
        issues.append('AI prompt bundles are prohibited.')
    if checks.get('functional_instructions') is True:
        if checks.get('instructions_generated_by_ai') is True:
            issues.append('AI-generated functional instructions are prohibited; disclosure is insufficient.')
        elif checks.get('instructions_generated_by_ai') is not False:
            unresolved.append('instructions_generated_by_ai')
    if checks.get('item_uses_ai') is True:
        disclosure = checks.get('ai_disclosure_text')
        if not isinstance(disclosure, str) or not disclosure.strip():
            issues.append('AI-created item requires an accurate description disclosure.')
        elif disclosure not in str(data.get('description', '')):
            issues.append('Supplied AI disclosure text is absent from description.')
    if checks.get('policy_scope_uncertain') is not False:
        unresolved.append('policy_scope_uncertain')
    # A photo-edit note is recommended even when the product itself is seller-authored.
    photo_edit = checks.get('listing_photo_ai_edited')
    if photo_edit is not None and type(photo_edit) is not bool:
        errors.append('policy_checks.listing_photo_ai_edited must be true, false or null.')
    if photo_edit is True:
        note = checks.get('photo_edit_note')
        if not isinstance(note, str) or not note.strip() or note not in str(data.get('description', '')):
            warnings.append('Best practice: consider a truthful note about AI edits to listing photos.')

    delivery = data.get('delivery', {})
    if not isinstance(delivery, dict):
        errors.append('delivery must be an object.')
        delivery = {}
    if delivery.get('mode') not in ('instant', 'made_to_order'):
        unresolved.append('delivery.mode')
    if delivery.get('digital_variations') is True:
        issues.append('Digital listing variations are unavailable.')
    elif delivery.get('digital_variations') is not False:
        unresolved.append('delivery.digital_variations')
    files = delivery.get('files')
    if files is None:
        unresolved.append('delivery.files')
    elif not isinstance(files, list):
        errors.append('delivery.files must be a list.')
    else:
        if len(files) > 5:
            errors.append('Digital delivery permits at most five files.')
        if delivery.get('mode') == 'instant' and not files:
            errors.append('Instant downloads require an attached file.')
        for i, file in enumerate(files, 1):
            if not isinstance(file, dict):
                errors.append(f'File {i} must be an object.')
                continue
            name, size = file.get('name'), file.get('size_mb')
            if not isinstance(name, str) or not re.fullmatch(r'[A-Za-z0-9_.-]{1,70}', name):
                errors.append(f'File {i} has an invalid buyer-visible filename.')
            elif Path(name).suffix.lower() not in SUPPORTED:
                errors.append(f'File {i} has an unsupported attachment type.')
            if size is None:
                unresolved.append(f'file_{i}_size')
            elif isinstance(size, bool) or not isinstance(size, (int, float)) or not 0 < size <= 20:
                errors.append(f'File {i} must have a positive size no greater than 20MB.')
    media = data.get('media', {})
    if not isinstance(media, dict):
        errors.append('media must be an object.')
        media = {}
    photos = media.get('photo_count')
    if photos is not None and (type(photos) is not int or not 0 <= photos <= 20):
        errors.append('Photo count must be an integer between zero and 20.')
    videos = media.get('video_durations_seconds', [])
    if not isinstance(videos, list):
        errors.append('Video durations must be a list.')
    else:
        if len(videos) > 2:
            errors.append('At most two listing videos are permitted.')
        if any(isinstance(v, bool) or not isinstance(v, (int, float)) or not 5 <= v <= 15 for v in videos):
            errors.append('Each listing video must be 5–15 seconds.')
    alt = media.get('alt_texts', [])
    if not isinstance(alt, list) or any(not isinstance(t, str) or len(t) > 250 for t in alt):
        errors.append('Alt text must be a list of strings up to 250 characters each.')
    warnings.extend('Policy issue: ' + issue for issue in issues)
    warnings.extend('Needs confirmation: ' + field for field in unresolved)
    return {'status': 'Policy issue identified' if issues else 'Needs confirmation' if unresolved or errors else 'Ready',
            'issues': issues, 'unresolved': unresolved,
            'basis': 'Supplied assertions only; not independent verification or Etsy approval.'}


def validate(data):
    errors = []
    warnings = []

    if not isinstance(data, dict):
        return ["Listing must be a JSON object."], [], {}

    title = data["title"] if isinstance(data.get("title"), str) else ""
    description = data["description"] if isinstance(data.get("description"), str) else ""
    tags = data.get("tags", [])

    if not title.strip():
        errors.append("Title is missing.")
    if not description.strip():
        errors.append("Description is missing.")
    if len(title) > TITLE_MAX:
        errors.append(f"Title is {len(title)} characters; max is {TITLE_MAX}.")

    word_count = len(re.findall(r"\b\w+[’'\-]?\w*\b", title))
    if word_count > 15:
        warnings.append(
            f"Title is {word_count} words. Etsy's 2026 guidance favors concise, scannable titles; consider fewer than 15 words when clarity allows."
        )

    if not isinstance(tags, list):
        errors.append("Tags must be a JSON list.")
        tags = []

    if len(tags) > TAG_COUNT:
        errors.append(f"Found {len(tags)} tags; Etsy permits at most {TAG_COUNT}.")
    elif len(tags) < TAG_COUNT:
        warnings.append(f"Found {len(tags)} tags; using all 13 is the optimization target, not a platform requirement.")

    normalized_tags = []
    for i, tag in enumerate(tags, 1):
        if not isinstance(tag, str):
            errors.append(f"Tag {i} must be a string.")
            normalized_tags.append("")
            continue
        if tag != tag.strip():
            errors.append(f"Tag {i} has surrounding whitespace.")
        if tag and (not tag[0].isalnum() or any(
                not (c.isalnum() or c in " '-’‘") for c in tag)):
            errors.append(f"Tag {i} contains unsupported characters or leading punctuation.")
        tag = tag.strip()
        if not tag:
            errors.append(f"Tag {i} is blank.")
        if len(tag) > TAG_MAX:
            errors.append(f"Tag {i} '{tag}' is {len(tag)} characters; max is {TAG_MAX}.")
        normalized_tags.append(normalized(tag))

    if len(set(normalized_tags)) != len(normalized_tags):
        errors.append("Duplicate tags detected.")

    # Warn on likely wasteful near-duplicates using token-set overlap.
    token_sets = []
    for tag in normalized_tags:
        tokens = set(re.findall(r"[a-z0-9]+", tag))
        token_sets.append(tokens)
    for i in range(len(token_sets)):
        for j in range(i + 1, len(token_sets)):
            a, b = token_sets[i], token_sets[j]
            if not a or not b:
                continue
            overlap = len(a & b) / max(1, len(a | b))
            if overlap >= 0.8:
                warnings.append(
                    f"Tags {i+1} and {j+1} are very similar ('{tags[i]}' / '{tags[j]}'); consider broader coverage."
                )

    combined = f"{title}\n{description}".lower()
    for pattern in RISKY_CLAIMS:
        if re.search(pattern, combined, flags=re.I):
            warnings.append(
                f"Potentially unsupported educational/efficacy claim detected: /{pattern}/. Verify evidence before publishing."
            )

    policy_errors = []
    policy = check_readiness(data, policy_errors, warnings)
    errors.extend(policy_errors)
    if "audit_v3" in data and "audit_v4" in data:
        errors.append("Supply a single audit version.")
    version = "audit_v4" if "audit_v4" in data else "audit_v3"
    audit = data.get(version, {})
    if not isinstance(audit, dict):
        errors.append(f"{version} must be an object.")
        audit = {}
    fields = ("parent", "teacher", "accuracy", "seo", "aeo")
    review = {}
    for field in fields:
        value = audit.get(field, "unknown") if version == "audit_v4" or field in fields[:2] else "unknown"
        if value not in ("pass", "revise", "unknown"):
            errors.append(f"Invalid editorial decision for {field}.")
            value = "unknown"
        if value != "pass" and version in data:
            warnings.append(f"Editorial review: {field} is {value}.")
        review[field] = value
    reported = audit.get("readiness")
    if reported not in ("Ready", "Needs confirmation", "Policy issue identified"):
        if version in data:
            warnings.append("Editorial review: record a policy readiness decision.")
    elif reported != policy["status"]:
        errors.append(f"Reported readiness {reported!r} conflicts with policy checks ({policy['status']}).")
    ready = (not errors and policy["status"] == reported == "Ready"
             and all(value == "pass" for value in review.values()))
    return errors, warnings, {
        "readiness": policy,
        "review": review,
        "publish_ready": ready,
        "title_chars": len(title),
        "title_words": word_count,
        "description_chars": len(description),
        "tag_count": len(tags),
        "tag_lengths": [len(str(t).strip()) for t in tags],
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("json_file", nargs="?", help="Path to listing JSON. Reads stdin if omitted.")
    args = parser.parse_args()

    try:
        if args.json_file:
            data = json.loads(Path(args.json_file).read_text(encoding="utf-8"))
        else:
            data = json.load(sys.stdin)
    except Exception as exc:
        print(f"ERROR: Could not parse JSON: {exc}", file=sys.stderr)
        return 2

    errors, warnings, metrics = validate(data)
    print(json.dumps({"valid": not errors, "publish_ready": metrics.get("publish_ready", False), "errors": errors, "warnings": warnings, "metrics": metrics}, indent=2))
    return 1 if errors or metrics.get("readiness", {}).get("issues") else 0


if __name__ == "__main__":
    raise SystemExit(main())
