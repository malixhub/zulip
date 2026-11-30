/* ASDPolicy: persistent composer in channel, topic and direct-message views. */
(() => {
    "use strict";
    let scheduled = false;
    let lastAttempt = 0;

    function eligible() {
        const hash = window.location.hash || "";
        return /^#narrow\/(?:channel|stream|dm|pm-with|pm)\//.test(hash);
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
        const reply = document.getElementById("left_bar_compose_reply_button_big");
        if (!reply || reply.disabled || reply.getClientRects().length === 0) {
            return;
        }
        if (Date.now() - lastAttempt < 1500) {
            scheduled = true;
            window.setTimeout(reopen, 1500 - (Date.now() - lastAttempt) + 20);
            return;
        }
        lastAttempt = Date.now();
        const previousFocus = document.activeElement;
        reply.click();
        if (document.activeElement?.matches("#compose-textarea, .new_message_textarea")) {
            document.activeElement.blur();
            if (previousFocus instanceof HTMLElement && previousFocus.isConnected && previousFocus !== document.body) previousFocus.focus({preventScroll:true});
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
        attributeFilter: ["class"],
    });
    window.addEventListener("hashchange", schedule);
    window.addEventListener("load", schedule);
    schedule();
})();
