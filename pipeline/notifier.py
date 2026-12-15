import os

import httpx


def notify(brief):
    url = os.getenv("NOTIFY_WEBHOOK_URL")
    if not url or brief.notified:
        return False
    provider = os.getenv("NOTIFY_PROVIDER") or "generic"
    title = "SummerDay · " + brief.headline
    site = os.getenv("SITE_URL", "")
    text = "\n\n".join(
        [title, brief.overview]
        + [f"• {h.topic}　{h.summary}" for h in brief.highlights]
        + [site]
    )
    payload = {
        "feishu": {
            "msg_type": "interactive",
            "card": {"elements": [{"tag": "markdown", "content": text}]},
        },
        "dingtalk": {"msgtype": "markdown", "markdown": {"title": title, "text": text}},
        "wecom": {"msgtype": "markdown", "markdown": {"content": text}},
        "bark": {"title": title, "body": text, "url": site},
        "telegram": {"chat_id": os.getenv("NOTIFY_TELEGRAM_CHAT_ID"), "text": text},
    }.get(provider, {"title": title, "text": text, "url": site})
    try:
        response = httpx.post(url, json=payload, timeout=12)
        response.raise_for_status()
        if "application/json" in response.headers.get("content-type", ""):
            obj = response.json()
            if (
                obj.get("ok") == False
                or obj.get("errcode", 0)
                or obj.get("code", 0) not in (0, 200)
            ):
                return False
        brief.notified = True
        return True
    except (ValueError, httpx.HTTPError, AttributeError):
        return False
