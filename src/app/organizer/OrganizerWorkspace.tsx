"use client";

import { createContext, useContext, useEffect, useRef, type MouseEvent, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { organizerSection, organizerSections, type OrganizerSectionId } from "@/lib/organizer-sections";
import "./organizer-workspace.css";

const SectionContext = createContext<OrganizerSectionId>("overview");

function selectSection(section: OrganizerSectionId) {
  const url = new URL(window.location.href);
  if (organizerSection(url.searchParams.get("section")) === section) return;
  url.searchParams.set("section", section);
  window.history.pushState(null, "", url);
}

export function OrganizerSectionLink({ section, children, className }: {
  section: OrganizerSectionId;
  children: ReactNode;
  className?: string;
}) {
  const active = useContext(SectionContext);
  function navigate(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    selectSection(section);
  }
  return <a href={`/organizer?section=${section}`} onClick={navigate} className={className}
    aria-current={active === section ? "page" : undefined}>{children}</a>;
}

export function OrganizerSection({ name, children }: { name: OrganizerSectionId; children: ReactNode }) {
  const active = useContext(SectionContext);
  return <div className="organizer-section" data-organizer-section={name} hidden={active !== name}>{children}</div>;
}

export function OrganizerWorkspace({ eventName, children }: { eventName: string; children: ReactNode }) {
  const params = useSearchParams();
  const active = organizerSection(params.get("section"));
  const current = organizerSections.find((section) => section.id === active)!;
  const heading = useRef<HTMLHeadingElement>(null);
  const previousSection = useRef(active);
  useEffect(() => {
    if (previousSection.current !== active) {
      heading.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: "instant" });
      previousSection.current = active;
    }
  }, [active]);

  return (
    <SectionContext value={active}>
      <main className="organizer-workspace">
        <aside className="organizer-sidebar">
          <div className="organizer-event-name">
            <p>Event workspace</p>
            <strong>{eventName}</strong>
          </div>
          <nav aria-label="Organizer sections" className="organizer-sidebar-nav">
            {organizerSections.map((section) => (
              <OrganizerSectionLink key={section.id} section={section.id}
                className={active === section.id ? "organizer-nav-link is-active" : "organizer-nav-link"}>
                {section.label}
              </OrganizerSectionLink>
            ))}
          </nav>
          <div className="organizer-sidebar-footer">
            <Link href="/home">Attendee view <span aria-hidden="true">↗</span></Link>
            <Link href="/speaker/main">Speaker console <span aria-hidden="true">↗</span></Link>
          </div>
        </aside>
        <div className="organizer-main">
          <div className="organizer-mobile-navigation">
            <label htmlFor="organizer-section-picker">Workspace section</label>
            <select id="organizer-section-picker" className="input" value={active}
              onChange={(event) => selectSection(organizerSection(event.target.value))}>
              {organizerSections.map((section) => <option key={section.id} value={section.id}>{section.label}</option>)}
            </select>
            <div className="organizer-mobile-links">
              <Link href="/home">Attendee view</Link>
              <Link href="/speaker/main">Speaker console</Link>
            </div>
          </div>
          <header className="organizer-page-header">
            <div>
              <h1 ref={heading} tabIndex={-1}>{current.label}</h1>
              <p>{current.description}</p>
            </div>
            <Link href="/organizer/run-sheet" className="btn btn-ghost text-sm">Run sheet</Link>
          </header>
          {children}
        </div>
      </main>
    </SectionContext>
  );
}
