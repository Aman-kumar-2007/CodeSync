import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { CheckCircle2, Trophy, X } from "lucide-react"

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
    const [item, setItem] = useState(null)
    const reduce = useReducedMotion()
    const previousUser = useRef(userId)
    useEffect(() => {
        if (previousUser.current !== userId) { setItem(null); previousUser.current = userId }
        const receive = event => {
            const value = event.detail
            if (value?.message && (!value.userId || value.userId === userId)) setItem({ ...value, time: performance.now() })
        }
        window.addEventListener("codesync:motion-feedback", receive)
        try {
            const saved = JSON.parse(sessionStorage.getItem("codesync_motion_sync") || "null")
            if (saved && userId) {
                sessionStorage.removeItem("codesync_motion_sync")
                if (saved.userId === userId && Date.now() - saved.timestamp < 120000)
                    setItem({ message: "Platforms synced successfully", time: performance.now() })
            }
        } catch {}
        return () => window.removeEventListener("codesync:motion-feedback", receive)
    }, [userId])
    useEffect(() => {
        if (!item) return
        const timeout = setTimeout(() => setItem(null), 4500)
        return () => clearTimeout(timeout)
    }, [item])
    if (!item) return null
    return <div className="cs-feedback" key={item.time}>
        {item.celebrate && !reduce && <div className="cs-confetti" aria-hidden="true">{Array.from({length: 18}, (_, i) =>
            <i key={i} style={{"--particle-x": `${Math.cos(i * 2.4) * (70 + (i % 4) * 30)}px`, "--particle-y": `${-40 - (i % 6) * 19}px`, "--particle-r": `${180 + i * 43}deg`, "--particle-color": ["#fbbf24", "#34d399", "#818cf8", "#fb7185"][i % 4]}}/>
        )}</div>}
        <div className="cs-feedback-card" role="status">
            {item.celebrate ? <Trophy size={19} className="text-primary" /> : <CheckCircle2 size={19} className="text-emerald-500"/>}
            <span>{item.message}</span>
            <button type="button" aria-label="Dismiss message" onClick={() => setItem(null)}><X size={16}/></button>
        </div>
    </div>
}
