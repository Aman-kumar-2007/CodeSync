import { useEffect, useState, lazy, Suspense } from "react";
import { Rewind as Icon, LoaderCircle } from "lucide-react";
import { season } from "./data";
const Story = lazy(() => import("./Story"));
export default function Rewind({ profile }) {
  const [year, setYear] = useState(() => season());
  const [open, setOpen] = useState(false);
  useEffect(() => {
    function tick() {
      const next = season();
      setYear(next);
      if (!next) setOpen(false);
    }
    const timer = setInterval(tick, 60000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  if (!year || !profile?.userId) return null;
  return (
    <>
      <button
        type="button"
        aria-label={"Open CodeSync Rewind " + year}
        title={"CodeSync Rewind " + year}
        onClick={() => setOpen(true)}
        className="flex items-center justify-center gap-2 rounded-xl h-10 w-10 sm:w-auto sm:px-3 bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-xs font-bold shadow-sm transition-transform hover:scale-105 motion-reduce:transform-none"
      >
        <Icon size={17} />
        <span className="hidden sm:inline">Rewind {year}</span>
      </button>
      {open && (
        <Suspense
          fallback={<LoaderCircle className="animate-spin" size={16} />}
        >
          <Story
            key={profile.userId}
            profile={profile}
            year={year}
            close={() => setOpen(false)}
          />
        </Suspense>
      )}
    </>
  );
}
