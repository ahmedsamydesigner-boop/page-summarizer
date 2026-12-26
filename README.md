# Page Summarizer — ملخص الصفحة

A Chrome extension: five lines that tell you what a page is about, plus every contact detail on it — emails, phone numbers, WhatsApp and social profiles — each with a copy button.

![Arabic UI](docs/screenshot-ar.png)
![English UI](docs/screenshot-en.png)

## What it does

- **Five lines.** The model is told exactly what each line should be: topic, three lines of substance, then a takeaway. No "this page is about…" filler.
- **Contacts, without a key.** Emails, phones, `wa.me` links, Facebook, Instagram, X, LinkedIn, TikTok, YouTube and Telegram are pulled straight from the page in the extension, offline. The same number written three ways (`0100…`, `+20100…`, `wa.me/20100…`) is shown once, in its `+` form.
- **Summary language:** the page's own language, Arabic, or English.
- **Copy** any single contact, the whole contact list, or the five-line summary.

## Install

1. `chrome://extensions` → turn on **Developer mode** → **Load unpacked** → pick this folder.
2. Open the popup, paste your free Gemini key from [aistudio.google.com/apikey](https://aistudio.google.com/apikey) (stored in `chrome.storage.local`).
3. Open any page and press **لخّص الصفحة**.

## Permissions

| Permission | Why |
| --- | --- |
| `activeTab` | read the page you are on, only when you press the button |
| `scripting` | inject the small reader that returns the page text and links |
| `storage` | keep your key, model and language choice |

No host permissions, no background worker, no analytics.

## How it was tested

13 automated checks in Chromium with the extension APIs stubbed:

- the Gemini request carries the page text and the five-line instruction;
- five summary lines render, and the first matches the model output;
- contacts are extracted from a realistic contact page: email, two phone numbers, WhatsApp, Facebook, Instagram — with the duplicate phone formats collapsed to one;
- copy-all works; the English UI switches;
- **without a key** it still lists the contacts and asks for the key (contacts never need the network);
- a rejected key gets a plain-language message.

**What was stubbed:** the `chrome.*` APIs and the Gemini HTTP response, because this Chrome build (159) no longer loads unpacked extensions in automation. The manifest was validated with Chrome's own packer, and the live Gemini endpoint plus its CORS behaviour were checked from a browser. Load it once in your own Chrome to confirm the context-menu-free flow end to end.

## بالعربي

إضافة كروم: خمسة سطور تلخص أي صفحة، وكل بيانات التواصل اللي عليها — إيميلات وأرقام وواتساب وحسابات سوشيال — كل واحدة بزر نسخ. بيانات التواصل تُستخرج من الصفحة نفسها بدون إنترنت وبدون مفتاح، والرقم الواحد بأكثر من صيغة يظهر مرة واحدة. المفتاح المجاني يُحفظ في المتصفح فقط.
