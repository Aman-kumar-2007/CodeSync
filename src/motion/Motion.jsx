import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { toast } from "../feedback/store"

const query = "(prefers-reduced-motion: reduce)"
const reduced = () => typeof window === "undefined" || typeof window.matchMedia !== "function" || typeof window.requestAnimationFrame !== "function" || window.matchMedia(query).matches
const subscribe = notify => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {}
    const media = window.matchMedia(query)
    if (!media.addEventListener) return () => {}
    media.addEventListener("change", notify)
    return () => media.removeEventListener("change", notify)
}
export function useReducedMotion() {
    return useSyncExternalStore(subscribe, reduced, () => true)
}

// Leave semantic values intact while animating the visible integer.
export function Count({ value, suffix = "" }) {
    const number = typeof value === "number" ? value : NaN
    const reduce = useReducedMotion()
    const [display, setDisplay] = useState(() => reduce || !Number.isSafeInteger(number) ? number : 0)
    const last = useRef(display)
    useEffect(() => {
        if (!Number.isSafeInteger(number) || reduce) {
            last.current = number
            setDisplay(number)
            return
        }
        const start = Number.isSafeInteger(last.current) ? last.current : number
        // Count up on first appearance, then animate from the last displayed value.
        if (start === number) { setDisplay(number); return }
        let frame
        const began = performance.now()
        function tick(time) {
            const p = Math.min(1, (time - began) / 520)
            const v = Math.round(start + (number - start) * (1 - (1 - p) ** 3))
            last.current = v
            setDisplay(v)
            if (p < 1) frame = requestAnimationFrame(tick)
        }
        frame = requestAnimationFrame(tick)
        return () => cancelAnimationFrame(frame)
    }, [number, reduce])
    if (reduce || !Number.isSafeInteger(number)) return <>{value}{suffix}</>
    return <span className="cs-count"><span className="sr-only">{number}{suffix}</span><span aria-hidden="true">{reduce || !Number.isSafeInteger(display) ? number : display}{suffix}</span></span>
}

// A finite glow/reveal begins when the heatmap actually enters the viewport.
export function useVisibleOnce() {
    const [node, ref] = useState(null)
    const [visible, setVisible] = useState(false)
    useEffect(() => {
        if (visible || !node) return
        if (typeof IntersectionObserver === "undefined") { setVisible(true); return }
        const observer = new IntersectionObserver(entries => {
            if (entries.some(entry => entry.isIntersecting)) { setVisible(true); observer.disconnect() }
        }, { threshold: 0.1 })
        observer.observe(node)
        return () => observer.disconnect()
    }, [visible, node])
    return [ref, visible]
}

export function usePageMotion(page) {
    const ref = useRef(null)
    const reduce = useReducedMotion()
    useEffect(() => {
        if (reduce || !ref.current?.animate) return
        const animation = ref.current.animate([{ opacity: 0.8 }, { opacity: 1 }], {
            duration: 180, easing: "ease-out",
        })
        return () => animation.cancel()
    }, [page, reduce])
    return ref
}

export function MotionFeedback({ userId }) {
    useEffect(() => {
        const receive = event => {
            const value = event.detail
            if (value?.message && (!value.userId || value.userId === userId))
                toast.success(value.message, { celebrate: value.celebrate })
        }
        window.addEventListener("codesync:motion-feedback", receive)
        try {
            const saved = JSON.parse(sessionStorage.getItem("codesync_motion_sync") || "null")
            if (saved && userId) {
                sessionStorage.removeItem("codesync_motion_sync")
                if (saved.userId === userId && Date.now() - saved.timestamp < 120000)
                    toast[saved.type === "warning" ? "warning" : "success"](saved.message || "Platforms synced successfully.")
            }
        } catch {}
        return () => window.removeEventListener("codesync:motion-feedback", receive)
    }, [userId])
    return null
}
