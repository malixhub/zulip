/* ASDPolicy: persistent composer v5, including filtered message views. */
(() => {
    "use strict";
    let scheduled = false;
    let lastAttempt = 0;

    function eligible() {
        const hash = window.location.hash || "";
        return /^#narrow\/(?:channel|stream|dm|pm-with|pm)\//.test(hash)
            || /^#narrow\/(?:is|has)\/(?:mentioned|reacted|reaction|reactions|starred)(?:\/|$)/.test(hash)
            || /^#(?:mentions|reactions)(?:\/|$)/.test(hash);
    }

    function reopen() {
        scheduled = false;
        if (!eligible()) {
            return;
        }
        const composer = document.getElementById("compose");
        if (!composer || composer.classList.contains("compose-box-open")) {
            return;
        }
        // A channel-wide view uses the native new-conversation action.
        const hash = window.location.hash || "";
        const channelWide = /^#narrow\/(?:channel|stream)\/[^/]+\/?$/.test(hash);
        const reply = document.getElementById(channelWide
            ? "new_conversation_button"
            : "left_bar_compose_reply_button_big");
        if (channelWide && reply?.hasAttribute("data-conversation-type")
            && reply.getAttribute("data-conversation-type") !== "stream") return;
        if (!reply || reply.disabled || reply.getClientRects().length === 0) {
            return;
        }
        if (Date.now() - lastAttempt < 1500) {
            scheduled = true;
            window.setTimeout(reopen, 1500 - (Date.now() - lastAttempt) + 20);
            return;
        }
        lastAttempt = Date.now();
        // Let Zulip finish its native opening and focus lifecycle.
        reply.click();
        // If Zulip has initialized the matching recipient but subsequently
        // removed its open class, restore the visual state for this topic.
        if (!channelWide && /^#narrow\/(?:channel|stream)\/[^/]+\/topic\//.test(hash)) {
            window.setTimeout(() => {
                if (window.location.hash !== hash || !composer.isConnected ||
                    composer.classList.contains("compose-box-open") || reply.disabled) return;
                const textarea = document.getElementById("compose-textarea");
                const recipient = document.querySelector("#compose_select_recipient_widget .decorated-channel-name");
                const expected = reply.querySelector(".decorated-channel-name");
                const normalize = (value) => (value || "").replace(/\s+/g, " ").trim();
                if (!textarea || !recipient || !expected ||
                    normalize(recipient.textContent) !== normalize(expected.textContent)) return;
                const label = normalize(reply.textContent);
                const placeholder = normalize(textarea.placeholder);
                const topic = label.split(" > ").slice(1).join(" > ");
                if (!topic || !placeholder.endsWith(" > " + topic)) return;
                composer.classList.add("compose-box-open");
            }, 500);
        }
    }

    function schedule() {
        if (scheduled) return;
        scheduled = true;
        window.setTimeout(reopen, 250);
    }

    const observer = new MutationObserver(schedule);
    observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["class", "data-conversation-type", "disabled", "style"],
    });
    window.addEventListener("hashchange", schedule);
    window.addEventListener("load", schedule);
    window.setInterval(() => {
        if (document.visibilityState === "visible" && eligible()) schedule();
    }, 1000);
    schedule();
})();
