"""Outfit upload, analysis, AI concept lookup, and recommendation ranking helpers."""

import os
import re

from flask import current_app, session

import app.cloudflare_ai_service as cloudflare_ai_service
import app.gemini_service as gemini_service

_UPLOAD_FOLDER = os.path.abspath(
    os.path.join(os.path.dirname(__file__), '..', 'static', 'uploads', 'outfits')
)
_MAX_SIZE = 5 * 1024 * 1024   # 5 MB
_ALLOWED_EXT = {'jpg', 'jpeg', 'png'}


def _allowed_ext(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in _ALLOWED_EXT


def _magic_type(header: bytes):
    """Return 'jpg', 'png', or None based on magic bytes."""
    if header[:3] == b'\xff\xd8\xff':
        return 'jpg'
    if header[:4] == b'\x89PNG':
        return 'png'
    return None


def _fmt_size(n):
    return f'{n/1024:.1f} KB' if n < 1_048_576 else f'{n/1_048_576:.2f} MB'


def _get_valid_session_concepts():
    """Return session-stored AI shoe concept dicts whose image files exist on disk."""
    raw = session.get('outfit_ai_concepts')
    if not isinstance(raw, list):
        return []
    concepts_dir = os.path.join(current_app.static_folder, 'uploads', 'ai_concepts')
    valid = []
    for item in raw:
        if not isinstance(item, dict):
            continue
        img_url = str(item.get('image_url') or '')
        fname = os.path.basename(img_url)
        if fname and os.path.isfile(os.path.join(concepts_dir, fname)):
            valid.append(item)
    return valid


def _find_ai_concept(concept_id: str):
    """Resolve an AI-generated shoe concept from session or server cache."""
    cid = str(concept_id or '').strip()
    if not cid:
        return None
    for c in _get_valid_session_concepts():
        if c.get('id') == cid:
            return dict(c)
    found = cloudflare_ai_service.get_outfit_concept_by_id(cid)
    if found:
        concepts_dir = os.path.join(current_app.static_folder, 'uploads', 'ai_concepts')
        fname = os.path.basename(str(found.get('image_url') or ''))
        if fname and os.path.isfile(os.path.join(concepts_dir, fname)):
            return found
    return None


def _normalize_outfit_occasion(raw_val) -> str:
    """Normalize occasion preference into a supported occasion or empty string."""
    val = str(raw_val or '').strip().lower()
    if val in ('wedding', 'formal', 'casual', 'regular', 'party', 'sport'):
        return val
    return ''


def _normalize_outfit_shoe_style(raw_val) -> str:
    """Normalize women's heel/shoe style preference using shared AI service rules."""
    return cloudflare_ai_service._normalize_shoe_style(raw_val)


def _is_complete_outfit_analysis(cached, expected_filename: str | None = None) -> bool:
    """Return True only when cached Gemini analysis includes target_gender."""
    if not isinstance(cached, dict):
        return False
    if cached.get('success') is not True or cached.get('source') != 'gemini':
        return False
    if expected_filename and cached.get('outfit_filename') not in (None, expected_filename):
        return False
    return cached.get('target_gender') in ('Men', 'Women', 'Unisex')


def _ensure_fresh_outfit_analysis():
    """Return current session outfit analysis, upgrading legacy cached entries if the file is on disk."""
    cached = session.get('outfit_analysis')
    if not isinstance(cached, dict) or cached.get('success') is not True:
        return None
    if _is_complete_outfit_analysis(cached):
        return cached

    raw_name = session.get('outfit_filename')
    outfit_filename = os.path.basename(raw_name) if raw_name else None
    if outfit_filename:
        image_path = os.path.join(_UPLOAD_FOLDER, outfit_filename)
        if os.path.isfile(image_path):
            fresh = gemini_service.analyze_outfit_image(image_path)
            fresh.pop('status_code', None)
            if fresh.get('success') is True and fresh.get('source') == 'gemini':
                fresh['outfit_filename'] = outfit_filename
                session['outfit_analysis'] = fresh
                session.pop('outfit_ai_concepts', None)
                session.modified = True
                return fresh
    return cached


def _is_gender_compatible_for_reco(shoe: dict, target_gender: str) -> bool:
    """Strictly filter out opposite-gender footwear for Men or Women outfits."""
    if not target_gender or target_gender.lower() in ('all', 'unisex'):
        return True
    g = str(shoe.get('gender') or 'Unisex').strip().lower()
    name = str(shoe.get('shoe_name') or shoe.get('name') or '').lower()
    cat = str(shoe.get('category') or '').lower()
    if target_gender.lower() == 'men':
        if g == 'women':
            return False
        if any(tok in name or tok in cat for tok in ('women', 'heel', 'stiletto', 'slingback', 'jewel', 'court shoes', 'sandal')):
            return False
        return g in ('men', 'unisex', '')
    if target_gender.lower() == 'women':
        if g == 'men':
            return False
        if re.search(r"\bmen'?s\b", name):
            return False
        return g in ('women', 'unisex', '')
    return True


def _shoe_matches_womens_style(shoe: dict, shoe_style: str, occasion: str = '') -> tuple[bool, int, str]:
    """Return (matches, bonus_score, reason) for a women's heel/shoe silhouette filter."""
    if not shoe_style:
        return True, 0, ''

    name = str(shoe.get('shoe_name') or shoe.get('name') or '').lower()
    cat = str(shoe.get('category') or '').lower()
    s_style = str(shoe.get('style') or '').lower()
    desc = str(shoe.get('description') or '').lower()
    haystack = f'{name} {cat} {s_style} {desc}'

    if shoe_style == 'high_heels':
        if cat == 'heels' or 'high heel' in haystack or 'stiletto' in haystack:
            return True, 24, 'High Heels'
        return False, 0, ''

    if shoe_style == 'semi_heel':
        if any(tok in haystack for tok in ('high heels', 'high heel', 'stiletto', 'hiking', 'sport', 'sneaker', 'runner', 'casual')):
            return False, 0, ''
        if any(tok in haystack for tok in ('slingback', 'salon', 'jewel', 'semi heel', 'kitten')) or cat == 'formal':
            return True, 24, 'Semi Heel'
        return False, 0, ''

    if shoe_style == 'flat':
        if any(tok in haystack for tok in ('heel', 'stiletto', 'slingback', 'salon', 'jewel')):
            return False, 0, ''
        if cat in ('flats', 'casual', 'loafers') or any(tok in haystack for tok in ('flat', 'canvas', 'loafer', 'ballet', 'jutti', 'slip-on')):
            return True, 24, 'Flat Silhouette'
        return False, 0, ''

    if shoe_style == 'wedge':
        if any(tok in haystack for tok in ('high heels', 'high heel', 'stiletto', 'hiking', 'sport', 'sneaker')):
            return False, 0, ''
        if any(tok in haystack for tok in ('wedge', 'platform', 'slingback', 'curvy')) or cat == 'sandals':
            return True, 20, 'Wedge / Platform'
        return False, 0, ''

    if shoe_style == 'sandal':
        if occasion in ('wedding', 'formal', 'party') and any(tok in name for tok in ('hiking', 'sport')):
            return False, 0, ''
        if cat == 'sandals' or any(tok in haystack for tok in ('sandal', 'slingback', 'mule')):
            return True, 22, 'Sandal'
        return False, 0, ''

    if shoe_style == 'sneaker':
        if any(tok in haystack for tok in ('heel', 'stiletto', 'sandal', 'slingback')):
            return False, 0, ''
        if cat in ('sneakers', 'running', 'casual', 'loafers') or any(tok in haystack for tok in ('sneaker', 'runner', 'court', 'flex', 'canvas')):
            return True, 22, 'Sneaker'
        return False, 0, ''

    return True, 0, ''


def _filter_and_rank_recommendations(
    catalog_shoes: list[dict],
    analysis: dict | None,
    style_override: str | None = None,
    gender_override: str | None = None,
    occasion_override: str | None = None,
    shoe_style_override: str | None = None,
) -> tuple[list[dict], str, str]:
    """Filter catalog shoes strictly by target gender, customer occasion, women's heel/shoe style, and outfit style."""
    occasion = _normalize_outfit_occasion(occasion_override)
    raw_shoe_style = _normalize_outfit_shoe_style(shoe_style_override)
    style = (style_override if style_override is not None else (analysis.get('style_category') if analysis else 'All')) or 'All'
    raw_gender = gender_override if gender_override is not None else (analysis.get('target_gender') if analysis else 'All')
    target_gender = str(raw_gender or 'All').strip().capitalize()
    if target_gender not in ('Men', 'Women', 'Unisex', 'All'):
        target_gender = 'All'

    shoe_style = '' if target_gender == 'Men' else raw_shoe_style

    STYLE_MAP = {
        'streetwear': ['Sneakers', 'Casual'],
        'casual': ['Casual', 'Sneakers', 'Loafers'],
        'formal': ['Loafers', 'Formal'],
        'traditional': ['Loafers', 'Formal'],
        'ethnic': ['Loafers', 'Formal'],
        'festive': ['Loafers', 'Formal'],
        'smart casual': ['Loafers', 'Formal', 'Casual'],
        'athletic': ['Sneakers', 'Running'],
        'minimalist': ['Loafers', 'Formal', 'Casual', 'Sneakers'],
    }

    gender_pool = [s for s in catalog_shoes if _is_gender_compatible_for_reco(s, target_gender)]
    if not gender_pool:
        gender_pool = list(catalog_shoes)

    rec_styles = [str(x).lower() for x in ((analysis or {}).get('recommended_shoe_styles') or [])]
    traits = [str(x).lower() for x in ((analysis or {}).get('style_traits') or [])]
    outfit_type = str((analysis or {}).get('outfit_type') or '').lower()
    context_text = f"{style.lower()} {outfit_type} {' '.join(traits)} {' '.join(rec_styles)}"

    is_ethnic_outfit = any(k in context_text for k in cloudflare_ai_service.SOUTH_ASIAN_ETHNIC_KEYWORDS)
    is_formal_or_ethnic = (
        occasion in ('wedding', 'formal', 'party')
        or (
            not occasion
            and (
                is_ethnic_outfit
                or any(k in context_text for k in ('formal', 'mojri', 'mojari', 'jutti', 'loafer', 'oxford', 'dress', 'suit', 'tuxedo'))
            )
        )
    )

    mapped_cats = [c.lower() for c in STYLE_MAP.get(style.lower(), [style.lower()])]
    athletic_noise_tokens = (
        'adidas', 'nike', 'jordan', 'vans', 'skechers', 'runner', 'sneaker',
        'cleat', 'freebie', 'low poly', 'cat shoe', 'etrusco',
    )
    ethnic_casual_exclude_tokens = athletic_noise_tokens + ('urban street', 'keds', 'trainer', 'mono classic')
    sport_tokens = ('sport', 'hiking', 'runner', 'running', 'nike', 'adidas', 'jordan', 'skechers', 'etrusco')

    reco_keywords = set()
    for rs in rec_styles:
        for tok in rs.replace('/', ' ').replace('-', ' ').split():
            if len(tok) >= 4 and tok not in ('shoes', 'shoe', 'formal', 'casual'):
                reco_keywords.add(tok)
    if occasion in ('wedding', 'formal', 'party') or (not occasion and any(k in context_text for k in ('mojri', 'mojari', 'jutti', 'loafer', 'slip-on', 'sherwani', 'panjabi'))):
        reco_keywords.update({'loafer', 'loafers', 'slip-on', 'slip', 'oxford', 'leather', 'formal'})

    occasion_cats = None
    if occasion == 'wedding':
        occasion_cats = {'heels', 'formal', 'sandals'} if target_gender == 'Women' else (
            {'loafers', 'formal'} if target_gender == 'Men' else {'loafers', 'formal', 'heels'}
        )
    elif occasion == 'party':
        occasion_cats = {'heels', 'formal', 'sandals'} if target_gender == 'Women' else (
            {'loafers', 'formal'} if target_gender == 'Men' else {'heels', 'formal', 'loafers'}
        )
    elif occasion == 'formal':
        occasion_cats = {'formal', 'heels', 'sandals'} if target_gender == 'Women' else (
            {'formal', 'loafers'} if target_gender == 'Men' else {'formal', 'loafers', 'heels'}
        )
    elif occasion == 'casual':
        if is_ethnic_outfit and target_gender == 'Men':
            occasion_cats = {'loafers', 'sandals', 'casual'}
        elif is_ethnic_outfit and target_gender == 'Women' and shoe_style != 'sneaker':
            occasion_cats = {'casual', 'flats', 'sandals', 'loafers'}
        else:
            occasion_cats = {'casual', 'sneakers', 'running'}
    elif occasion == 'regular':
        if is_ethnic_outfit and target_gender == 'Men':
            occasion_cats = {'loafers', 'sandals', 'casual'}
        elif is_ethnic_outfit and target_gender == 'Women' and shoe_style != 'sneaker':
            occasion_cats = {'casual', 'flats', 'sandals', 'loafers'}
        else:
            occasion_cats = {'casual', 'sneakers', 'loafers', 'flats', 'sandals', 'running'}
    elif occasion == 'sport':
        occasion_cats = {'sneakers', 'running', 'hiking', 'sandals'}

    scored = []
    for item in gender_pool:
        shoe = dict(item)
        name = str(shoe.get('shoe_name') or shoe.get('name') or '').lower()
        cat = str(shoe.get('category') or '').lower()
        s_style = str(shoe.get('style') or '').lower()
        desc = str(shoe.get('description') or '').lower()
        s_gender = str(shoe.get('gender') or 'Unisex').strip().capitalize()
        haystack = f'{name} {cat} {s_style} {desc}'

        score = 0
        reasons = []

        if target_gender in ('Men', 'Women'):
            if s_gender == target_gender:
                score += 30
                reasons.append(f"{target_gender}'s fit")
            elif s_gender == 'Unisex':
                score += 5

        if shoe_style:
            ok_style, style_bonus, style_reason = _shoe_matches_womens_style(shoe, shoe_style, occasion)
            if not ok_style:
                continue
            score += style_bonus
            if style_reason:
                reasons.append(style_reason)

        if occasion:
            if occasion == 'sport':
                if cat in ('formal', 'heels', 'loafers', 'casual') and not any(tok in name for tok in sport_tokens):
                    continue
                if cat == 'sandals' and not any(tok in name for tok in ('hiking', 'sport')):
                    continue
                if cat not in occasion_cats and not any(tok in haystack for tok in sport_tokens):
                    continue
                score += 35
                reasons.append('Sport Active')
            elif occasion == 'regular':
                if cat == 'heels' or 'high heel' in haystack or 'stiletto' in haystack:
                    continue
                if cat == 'formal' and not shoe_style:
                    continue
                if any(tok in name for tok in ('hiking', 'cleat', 'etrusco')):
                    continue
                if cat not in occasion_cats:
                    continue
                if is_ethnic_outfit and target_gender == 'Men':
                    if any(tok in haystack for tok in ethnic_casual_exclude_tokens):
                        continue
                    if cat in ('loafers', 'sandals'):
                        score += 25
                    elif any(tok in haystack for tok in ('slip-on', 'moccasin', 'loafer', 'canguro', 'sandal')):
                        score += 12
                elif is_ethnic_outfit and target_gender == 'Women' and shoe_style != 'sneaker':
                    if any(tok in haystack for tok in athletic_noise_tokens) or any(tok in name for tok in ('hiking', 'sport')):
                        continue
                score += 35
                reasons.append(f'Regular {cat.title()}')
            else:
                if occasion in ('wedding', 'formal', 'party') and shoe_style == 'flat' and target_gender == 'Women':
                    if any(tok in haystack for tok in athletic_noise_tokens):
                        continue
                elif cat not in occasion_cats:
                    continue
                if occasion in ('wedding', 'formal', 'party'):
                    if any(tok in haystack for tok in athletic_noise_tokens):
                        continue
                    if target_gender == 'Women' and cat == 'sandals' and any(tok in name for tok in ('hiking', 'sport')):
                        continue
                    if occasion in ('wedding', 'party') and cat == 'loafers':
                        score += 12
                    elif occasion == 'formal' and cat == 'formal':
                        score += 12
                elif occasion == 'casual':
                    if s_style in ('formal', 'heels'):
                        continue
                    if is_ethnic_outfit and target_gender == 'Men':
                        if any(tok in haystack for tok in ethnic_casual_exclude_tokens) or any(tok in name for tok in ('hiking', 'cleat')):
                            continue
                        if cat in ('loafers', 'sandals'):
                            score += 25
                        elif any(tok in haystack for tok in ('slip-on', 'moccasin', 'loafer', 'canguro', 'sandal')):
                            score += 12
                    elif is_ethnic_outfit and target_gender == 'Women' and shoe_style != 'sneaker':
                        if any(tok in haystack for tok in athletic_noise_tokens) or any(tok in name for tok in ('hiking', 'sport')):
                            continue
                score += 35
                reasons.append(f"{occasion.title()} {cat.title()}")
        elif style.lower() == 'all' or shoe_style:
            score += 10
        else:
            cat_match = (cat in mapped_cats) or (s_style == style.lower())
            kw_hits = [kw for kw in reco_keywords if kw in haystack]
            kw_match = bool(kw_hits)

            if not (cat_match or kw_match):
                continue

            if is_formal_or_ethnic:
                if any(tok in haystack for tok in athletic_noise_tokens):
                    continue
                if cat in ('casual', 'sneakers', 'running') and not kw_match:
                    continue

            if cat_match:
                score += 28
                reasons.append(f'{cat.title()} style')

            if is_formal_or_ethnic and (
                any(k in cat for k in ('loafer', 'formal'))
                or any(k in name for k in ('oxford', 'loafer', 'slip-on', 'formal', 'leather shoes', 'dress'))
            ):
                score += 25
                if 'Formal' not in ' '.join(reasons):
                    reasons.append('Formal / dress silhouette')

            if kw_hits:
                score += min(30, 15 * len(kw_hits))
                reasons.append('Matches ' + kw_hits[0].title())

        if shoe.get('is_customizable'):
            score += 8

        if score > 0 or style.lower() == 'all':
            shoe['match_score'] = score
            shoe['match_reason'] = ' · '.join(reasons[:2]) if reasons else f'{s_gender} {cat.title()}'
            scored.append((score, shoe))

    if scored:
        scored.sort(key=lambda pair: (-pair[0], str(pair[1].get('shoe_name') or '')))
        display_parts = []
        if occasion:
            display_parts.append(occasion.title())
        if shoe_style:
            display_parts.append(shoe_style.replace('_', ' ').title())
        display_style = ' · '.join(display_parts) if display_parts else style
        return [pair[1] for pair in scored[:12]], display_style, target_gender

    if occasion or shoe_style:
        display_parts = []
        if occasion:
            display_parts.append(occasion.title())
        if shoe_style:
            display_parts.append(shoe_style.replace('_', ' ').title())
        return [], (' · '.join(display_parts) or style), target_gender

    # Graceful fallback strictly within the gender-compatible pool when no explicit occasion or shoe_style is set
    fallback = []
    for item in gender_pool[:12]:
        shoe = dict(item)
        shoe['match_reason'] = f"{shoe.get('gender', 'Unisex')} {shoe.get('category', 'Footwear')}"
        fallback.append(shoe)
    return fallback, style, target_gender
