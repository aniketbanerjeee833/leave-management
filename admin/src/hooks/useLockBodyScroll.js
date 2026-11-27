import { useEffect } from "react";

export default function useLockBodyScroll(locked) {
    useEffect(() => {
        if (!locked) return;

        const body = document.body;
        const html = document.documentElement;

        const previousBodyOverflow = body.style.overflow;
        const previousHtmlOverflow = html.style.overflow;
        const previousBodyPaddingRight = body.style.paddingRight;

        body.style.overflow = "hidden";
        html.style.overflow = "hidden";

        return () => {
            body.style.overflow = previousBodyOverflow;
            html.style.overflow = previousHtmlOverflow;
            body.style.paddingRight = previousBodyPaddingRight;
        };
    }, [locked]);
}