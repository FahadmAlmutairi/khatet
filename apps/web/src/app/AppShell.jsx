import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { closestCenter, DndContext, MouseSensor, TouchSensor, useSensor, useSensors } from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Link, NavLink, Outlet, useLocation, useNavigate, useParams } from 'react-router'
import { apiReady, reportAvailable, timelineAvailable } from '../api/config.js'
import { isDemoSession } from '../api/demoSession.js'
import { inertOthers } from '../lib/inertOthers.js'
import { useMe, useProjects, useSignOut } from '../api/hooks.js'
import Avatar from '../components/Avatar.jsx'
import { BoardIcon, ChevronIcon, TimelineIcon, HistoryIcon, OverviewIcon, ReportIcon, CloseIcon, HomeIcon, MembersIcon, MenuIcon, PanelLeftIcon, PlusIcon, SettingsIcon, SignOutIcon } from '../components/icons.jsx'
import LanguageToggle from '../components/LanguageToggle.jsx'
import Logo from '../components/Logo.jsx'
import Button from '../components/ui/Button.jsx'
import Dialog from '../components/ui/Dialog.jsx'
import DemoBanner from '../features/demo/DemoBanner.jsx'
import { useLeaveDemo } from '../features/demo/demo.js'
import ProductTour from '../features/demo/ProductTour.jsx'
import NotificationsButton from '../features/notifications/NotificationsButton.jsx'
import { useProjectOrder } from '../features/projects/projectOrder.js'
import { isRtl } from '../i18n/index.js'
import { EASE } from '../lib/motion.js'

// Sizes and colours from the Figma "Project Sidebar" (page 08, Board 324:778).
// In the phone sidebar the current page also gets a Semi Bold label and a 3px green bar on
// its start edge, so colour is not the only sign of where you are (Figma: Mobile Sidebar Overlay).
function activeClass(mobile) {
  return mobile
    ? 'bg-nav-active font-semibold text-[#26352a] shadow-[inset_3px_0_0_var(--color-action)] rtl:shadow-[inset_-3px_0_0_var(--color-action)]'
    : 'bg-nav-active font-medium text-[#26352a]'
}

function subNavClass(mobile) {
  return ({ isActive }) =>
    `flex h-11 items-center gap-2 rounded-md px-2 text-sm lg:h-[30px] ${isActive ? activeClass(mobile) : 'text-nav hover:bg-surface'}`
}

// Projects slide only up and down while dragged.
const keepInColumn = ({ transform }) => ({ ...transform, x: 0 })

// One project in the sidebar. Dragging it with a mouse or a long press, or Alt+Up/Down on the keyboard
// (WCAG 2.5.7), moves it to a new place in the list.
function SortableProject({ project, current, open, mobile, onNavigate, onToggle, onKeyMove, draggedRef }) {
  const { t } = useTranslation('shell')
  const { listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: project.id })
  const listId = `project-pages-${project.id}`

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={isDragging ? 'relative z-10 rounded-lg bg-white shadow-[0_6px_16px_rgba(20,31,23,0.14)]' : undefined}
    >
      {/* A project opens to show its pages here; the person then picks the page. */}
      <button
        type="button"
        id={`project-toggle-${project.id}`}
        {...listeners}
        onClick={() => {
          if (!draggedRef.current) onToggle(project.id)
        }}
        onKeyDown={(event) => {
          if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return
          event.preventDefault()
          onKeyMove(project.id, event.key === 'ArrowUp' ? -1 : 1)
        }}
        aria-expanded={open}
        aria-controls={listId}
        aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
        aria-describedby="project-reorder-hint"
        className={`flex h-11 w-full touch-manipulation items-center gap-2 rounded-lg p-2 text-start text-sm font-medium lg:h-10 text-[#26352a] ${
          isDragging ? 'cursor-grabbing' : 'cursor-pointer'
        } ${current ? 'bg-[#f7faf6]' : 'hover:bg-surface'}`}
      >
        <span
          aria-hidden="true"
          className={`inline-flex size-6 shrink-0 items-center justify-center rounded-md text-xs font-medium ${
            current ? 'bg-[#e5eee4] text-[#4c6650]' : 'bg-[#f1f3f0] text-[#68736b]'
          }`}
        >
          {project.name.charAt(0).toUpperCase()}
        </span>
        <span className="flex-1 truncate"><bdi>{project.name}</bdi></span>
        <span aria-hidden="true" className="text-[#78847a]">
          <ChevronIcon direction={open ? 'up' : 'down'} size={14} />
        </span>
      </button>
      {open && (
        <ul id={listId} className="motion-reveal mt-2 flex flex-col gap-1 ps-6">
          <li>
            <NavLink to={`/projects/${project.id}/overview`} className={subNavClass(mobile)} onClick={onNavigate}>
              <OverviewIcon />
              {t('nav.overview')}
            </NavLink>
          </li>
          <li>
            <NavLink to={`/projects/${project.id}/board`} className={subNavClass(mobile)} onClick={onNavigate}>
              <BoardIcon />
              {t('nav.board')}
            </NavLink>
          </li>
          {timelineAvailable && (
            <li>
              <NavLink to={`/projects/${project.id}/timeline`} className={subNavClass(mobile)} onClick={onNavigate}>
                <TimelineIcon />
                {t('nav.timeline')}
              </NavLink>
            </li>
          )}
          <li>
            <NavLink to={`/projects/${project.id}/members`} className={subNavClass(mobile)} onClick={onNavigate}>
              <MembersIcon />
              {t('nav.members')}
            </NavLink>
          </li>
          {reportAvailable && (
            <li>
              <NavLink to={`/projects/${project.id}/report`} className={subNavClass(mobile)} onClick={onNavigate}>
                <ReportIcon />
                {t('nav.reports')}
              </NavLink>
            </li>
          )}
          <li>
            <NavLink to={`/projects/${project.id}/log`} className={subNavClass(mobile)} onClick={onNavigate}>
              <HistoryIcon />
              {t('nav.projectLog')}
            </NavLink>
          </li>
          {project.role === 'OWNER' && apiReady.projectSettings && (
            <li>
              <NavLink to={`/projects/${project.id}/settings`} className={subNavClass(mobile)} onClick={onNavigate}>
                <SettingsIcon />
                {t('nav.projectSettings')}
              </NavLink>
            </li>
          )}
        </ul>
      )}
    </li>
  )
}

function Sidebar({ onNavigate, onSignOut, openProjects, onToggleProject, mobile = false }) {
  const { t } = useTranslation('shell')
  const { projectId } = useParams()
  const me = useMe()
  const order = useProjectOrder(useProjects().data, me.data?.id)
  // A drag ends with the button still under the pointer, so its click must not also open or close the project.
  const draggedRef = useRef(false)

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
  )

  function onDragEnd({ active, over }) {
    draggedRef.current = true
    setTimeout(() => {
      draggedRef.current = false
    })
    if (over) order.move(active.id, over.id)
  }

  function moveByKey(id, step) {
    const index = order.projects.findIndex((project) => project.id === id)
    const target = order.projects[index + step]
    if (!target) return
    order.move(id, target.id)
    // The moved button is put back in the list, which drops its focus.
    requestAnimationFrame(() => document.getElementById(`project-toggle-${id}`)?.focus())
  }

  const names = new Map(order.projects?.map((project) => [project.id, project.name]))

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6">
      {/* The padding, taken back by the negative margin, leaves room for focus rings inside the scrolling area. */}
      <nav aria-label={t('nav.mainLabel')} className="-m-1.5 flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-1.5">
        <NavLink
          to="/projects"
          end
          onClick={onNavigate}
          className={({ isActive }) =>
            `flex h-11 shrink-0 items-center gap-2 rounded-lg px-2 text-sm lg:h-10 ${isActive ? activeClass(mobile) : 'text-nav hover:bg-surface'}`
          }
        >
          <HomeIcon />
          {t('nav.home')}
        </NavLink>

        <div className="flex shrink-0 flex-col gap-2">
          <div className="flex h-6 items-center justify-between">
            <h2 className="text-xs font-medium tracking-[1px] text-muted uppercase">{t('nav.projects')}</h2>
            <Link
              to="/projects?new=project"
              onClick={onNavigate}
              aria-label={t('nav.createProject')}
              className="inline-flex size-11 items-center justify-center rounded-md text-[#879388] lg:size-6 hover:bg-surface hover:text-heading"
            >
              <PlusIcon />
            </Link>
          </div>
          <span id="project-reorder-hint" hidden>
            {t('nav.reorderHint')}
          </span>
          {order.projects && (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              modifiers={[keepInColumn]}
              onDragEnd={onDragEnd}
              accessibility={{
                announcements: {
                  onDragStart: ({ active }) => t('nav.pickedUp', { name: names.get(active.id) }),
                  onDragOver: () => undefined,
                  onDragEnd: ({ active }) => t('nav.moved', { name: names.get(active.id) }),
                  onDragCancel: ({ active }) => t('nav.moveCancelled', { name: names.get(active.id) }),
                },
              }}
            >
              <SortableContext items={order.projects.map((project) => project.id)} strategy={verticalListSortingStrategy}>
                <ul className="flex flex-col gap-2">
                  {order.projects.map((project) => (
                    <SortableProject
                      key={project.id}
                      project={project}
                      current={project.id === projectId}
                      open={openProjects.has(project.id)}
                      mobile={mobile}
                      onNavigate={onNavigate}
                      onToggle={onToggleProject}
                      onKeyMove={moveByKey}
                      draggedRef={draggedRef}
                    />
                  ))}
                </ul>
              </SortableContext>
            </DndContext>
          )}
        </div>
      </nav>
      <div className="flex flex-col gap-2">
        <div className="h-px bg-line" />
        <NavLink
          to="/account"
          onClick={onNavigate}
          className={({ isActive }) =>
            `flex h-11 items-center gap-2 rounded-lg px-2 text-sm lg:h-9 ${isActive ? activeClass(mobile) : 'text-nav hover:bg-surface'}`
          }
        >
          <SettingsIcon />
          {t('nav.settings')}
        </NavLink>
        <button
          type="button"
          onClick={onSignOut}
          className="flex h-11 w-full items-center gap-2 rounded-lg px-2 lg:h-9 text-start text-sm text-nav hover:bg-surface"
        >
          <SignOutIcon />
          {t('nav.signOut')}
        </button>
        <div className="flex h-10 items-center gap-2">
          {me.data && <Avatar username={me.data.username} />}
          <span className="truncate text-sm font-medium text-body"><bdi>{me.data?.username}</bdi></span>
        </div>
      </div>
    </div>
  )
}

// A label that appears beside a rail control on hover or keyboard focus.
function RailTip({ children }) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 start-full z-50 ms-3 -translate-y-1/2 rounded-md bg-heading px-2.5 py-1 text-xs font-medium whitespace-nowrap text-white opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
    >
      {children}
    </span>
  )
}

const railItem = 'group relative inline-flex size-10 cursor-pointer items-center justify-center rounded-lg text-nav hover:bg-surface hover:text-heading'

// Collapsed desktop sidebar (like ChatGPT): the logo, Home, one tile per project and the user.
// Hovering the logo turns it into the open button; clicking any empty part of the rail opens it too.
function Rail({ onExpand, onOpenProject, expandButtonRef }) {
  const { t } = useTranslation('shell')
  const { projectId } = useParams()
  const me = useMe()
  const projects = useProjectOrder(useProjects().data, me.data?.id).projects

  return (
    <aside
      aria-label={t('nav.sidebarLabel')}
      onClick={(event) => {
        if (!event.target.closest('a, button')) onExpand()
      }}
      className="sidebar-enter sticky top-0 z-30 hidden h-dvh w-16 shrink-0 cursor-e-resize rtl:cursor-w-resize flex-col items-center gap-4 border-e border-line bg-white py-3 lg:flex"
    >
      <button
        type="button"
        ref={expandButtonRef}
        onClick={onExpand}
        aria-label={t('nav.expandSidebar')}
        aria-keyshortcuts={'Control+\\ Meta+\\'}
        className={railItem.replace('cursor-pointer', 'cursor-e-resize rtl:cursor-w-resize')}
      >
        <span className="inline-flex group-hover:hidden group-focus-visible:hidden">
          <Logo label="" size={28} />
        </span>
        <span className="hidden group-hover:inline-flex group-focus-visible:inline-flex">
          <PanelLeftIcon />
        </span>
        <RailTip>{t('nav.openSidebar')}</RailTip>
      </button>
      <nav aria-label={t('nav.mainLabel')} className="flex flex-col items-center gap-2">
        <NavLink to="/projects" end aria-label={t('nav.home')} className={({ isActive }) => `${railItem} ${isActive ? 'bg-nav-active text-heading' : ''}`}>
          <HomeIcon />
          <RailTip>{t('nav.home')}</RailTip>
        </NavLink>
        {projects?.map((project) => {
          const current = project.id === projectId
          return (
            <button
              type="button"
              key={project.id}
              onClick={() => onOpenProject(project.id)}
              aria-label={project.name}
              aria-current={current ? 'true' : undefined}
              className={railItem}
            >
              <span
                aria-hidden="true"
                className={`inline-flex size-7 items-center justify-center rounded-md text-xs font-medium ${
                  current ? 'bg-[#e5eee4] text-[#4c6650] ring-2 ring-action/40' : 'bg-[#f1f3f0] text-[#68736b]'
                }`}
              >
                {project.name.charAt(0).toUpperCase()}
              </span>
              <RailTip>{project.name}</RailTip>
            </button>
          )
        })}
      </nav>
      <NavLink to="/account" aria-label={t('nav.settings')} className={({ isActive }) => `mt-auto ${railItem} ${isActive ? 'bg-nav-active' : ''}`}>
        <SettingsIcon className="size-5" />
        <RailTip>{t('nav.settings')}</RailTip>
      </NavLink>
    </aside>
  )
}

const COLLAPSED_KEY = 'khatet.sidebarCollapsed'

function readCollapsed() {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === 'true'
  } catch {
    return false
  }
}

const SIDEBAR_WIDTH = 248
const RAIL_WIDTH = 64

const panelButton = 'inline-flex size-8 items-center justify-center rounded-md text-nav hover:bg-surface hover:text-heading'

// Asked before signing out, so a stray tap does not end the session. It lives here, outside the
// phone drawer, because iPhone Safari did not show a <dialog> opened from inside that fixed overlay.
function SignOutDialog({ open, onClose }) {
  const { t } = useTranslation(['shell', 'common'])
  const signOut = useSignOut()
  const navigate = useNavigate()
  const leaveDemo = useLeaveDemo()
  // In the live demo, signing out leaves the demo and goes back to the landing page.
  if (isDemoSession()) {
    return (
      <Dialog
        open={open}
        onClose={onClose}
        title={t('shell:signOut.leaveDemoTitle')}
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              {t('common:actions.cancel')}
            </Button>
            <Button
              onClick={() => {
                onClose()
                leaveDemo('/')
              }}
            >
              {t('shell:signOut.leaveDemoAction')}
            </Button>
          </>
        }
      >
        <p className="text-base">{t('shell:signOut.leaveDemoBody')}</p>
      </Dialog>
    )
  }
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t('shell:signOut.title')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common:actions.cancel')}
          </Button>
          <Button
            loading={signOut.isPending}
            onClick={() =>
              signOut.mutate(undefined, {
                onSuccess: () => {
                  onClose()
                  navigate('/sign-in', { replace: true })
                },
              })
            }
          >
            {t('shell:signOut.action')}
          </Button>
        </>
      }
    >
      <p className="text-base">{t('shell:signOut.body')}</p>
    </Dialog>
  )
}

export default function AppShell() {
  const { t } = useTranslation('shell')
  // The live demo (features/demo) shows a banner and the guided tour over the real screens.
  const demo = isDemoSession()
  const [menuOpen, setMenuOpen] = useState(false)
  const [confirmSignOut, setConfirmSignOut] = useState(false)
  // Desktop: the sidebar can be hidden to give the board more room; the choice is remembered.
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const hideButtonRef = useRef(null)
  const showButtonRef = useRef(null)
  const toggledRef = useRef(false)
  const contentRef = useRef(null)
  const firstRenderRef = useRef(true)

  // The page column jumps to its new width once, then slides from where it was to where it is
  // (FLIP). Only transform animates, so the browser does no layout work during the motion.
  useLayoutEffect(() => {
    if (firstRenderRef.current) {
      firstRenderRef.current = false
      return
    }
    const content = contentRef.current
    if (!content?.animate || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    if (!window.matchMedia?.('(min-width: 64rem)').matches) return
    const shift = SIDEBAR_WIDTH - RAIL_WIDTH
    const sign = isRtl() ? -1 : 1
    content.animate([{ transform: `translateX(${sign * (collapsed ? shift : -shift)}px)` }, { transform: 'translateX(0)' }], {
      duration: 280,
      easing: EASE,
    })
  }, [collapsed])

  // The pressed button disappears, so focus moves to the button that replaces it.
  useEffect(() => {
    if (!toggledRef.current) return
    toggledRef.current = false
    // Only when focus was lost with the hidden part; never pull it out of a field the user is typing in.
    if (document.activeElement && document.activeElement !== document.body) return
    ;(collapsed ? showButtonRef : hideButtonRef).current?.focus()
  }, [collapsed])

  function toggleSidebar() {
    toggledRef.current = true
    setCollapsed((value) => {
      try {
        localStorage.setItem(COLLAPSED_KEY, String(!value))
      } catch {
        // Private windows can block storage; the toggle still works for this visit.
      }
      return !value
    })
  }

  useEffect(() => {
    // Ctrl+\ (Cmd+\ on a Mac) shows or hides the sidebar, as in many editors.
    function onKeyDown(event) {
      if (event.key === '\\' && (event.ctrlKey || event.metaKey)) {
        event.preventDefault()
        toggleSidebar()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])
  // Which projects show their pages in the sidebar. The project being viewed always starts open.
  const { projectId } = useParams()
  const [openProjects, setOpenProjects] = useState(() => new Set(projectId ? [projectId] : []))
  const [shownProject, setShownProject] = useState(projectId)
  if (projectId !== shownProject) {
    setShownProject(projectId)
    if (projectId && !openProjects.has(projectId)) setOpenProjects(new Set(openProjects).add(projectId))
  }

  function toggleProject(id) {
    setOpenProjects((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  // From the collapsed rail, a project tile opens the sidebar with that project's pages showing.
  function openProjectFromRail(id) {
    setOpenProjects((current) => new Set(current).add(id))
    toggleSidebar()
  }
  const pageKey = useLocation().pathname
  // The phone sidebar is a modal dialog: the page behind is inert, Escape closes it, focus goes back
  // to the menu button, and it closes if the window grows to the desktop layout (review M10).
  const menuButtonRef = useRef(null)
  const drawerRef = useRef(null)
  useEffect(() => {
    if (!menuOpen) return undefined
    function onKeyDown(event) {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    const wide = window.matchMedia?.('(min-width: 1024px)')
    function onWide() {
      if (wide?.matches) setMenuOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    wide?.addEventListener('change', onWide)
    const release = drawerRef.current ? inertOthers(drawerRef.current) : () => {}
    const button = menuButtonRef.current
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      wide?.removeEventListener('change', onWide)
      release()
      if (document.activeElement === document.body || !document.activeElement) button?.focus()
    }
  }, [menuOpen])

  return (
    <div className="flex min-h-dvh bg-surface">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-4 focus:py-2"
      >
        {t('nav.skipToMain')}
      </a>

      {/* While the phone sidebar is open the desktop one is not rendered, so element IDs stay unique. */}
      {collapsed && !menuOpen && <Rail onExpand={toggleSidebar} onOpenProject={openProjectFromRail} expandButtonRef={showButtonRef} />}
      {!collapsed && !menuOpen && (
        <aside className="sidebar-enter sticky top-0 z-30 hidden h-dvh w-[248px] shrink-0 flex-col gap-6 border-e border-line bg-white p-4 lg:flex">
          <div className="flex items-center justify-between">
            <Link to="/projects" className="inline-flex size-8 items-center justify-center">
              <Logo label={t('nav.khatetHome')} />
            </Link>
            <button
              type="button"
              ref={hideButtonRef}
              onClick={toggleSidebar}
              aria-label={t('nav.collapseSidebar')}
              aria-keyshortcuts={'Control+\\ Meta+\\'}
              className={`group relative cursor-w-resize rtl:cursor-e-resize ${panelButton}`}
            >
              <PanelLeftIcon />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-full end-0 z-50 mt-2 rounded-md bg-heading px-2.5 py-1 text-xs font-medium whitespace-nowrap text-white opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
              >
                {t('nav.closeSidebar')}
              </span>
            </button>
          </div>
          <Sidebar onSignOut={() => setConfirmSignOut(true)} openProjects={openProjects} onToggleProject={toggleProject} />
        </aside>
      )}

      {menuOpen && (
        <div ref={drawerRef} className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-heading/30" onClick={() => setMenuOpen(false)} aria-hidden="true" />
          <aside
            id="mobile-sidebar"
            role="dialog"
            aria-modal="true"
            aria-label={t('nav.sidebarLabel')}
            className="absolute inset-y-0 start-0 flex w-72 max-w-[85vw] flex-col gap-6 bg-white p-4 shadow-xl"
          >
            <div className="-my-1.5 flex items-center justify-between">
              <Logo />
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label={t('nav.closeSidebar')}
                className="inline-flex size-11 items-center justify-center rounded-lg text-heading hover:bg-surface"
                autoFocus
              >
                <CloseIcon />
              </button>
            </div>
            <Sidebar
              mobile
              onNavigate={() => setMenuOpen(false)}
              onSignOut={() => {
                setMenuOpen(false)
                setConfirmSignOut(true)
              }}
              openProjects={openProjects} onToggleProject={toggleProject} />
          </aside>
        </div>
      )}

      <div ref={contentRef} className="flex min-w-0 flex-1 flex-col">
        {demo && <DemoBanner />}
        <header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b border-[#e3e5de] bg-white px-4 lg:px-8">
          <button
            type="button"
            ref={menuButtonRef}
            onClick={() => setMenuOpen(true)}
            aria-label={t('nav.openSidebar')}
            aria-expanded={menuOpen}
            aria-controls="mobile-sidebar"
            className="inline-flex size-11 items-center justify-center rounded-lg text-heading hover:bg-surface lg:hidden"
          >
            <MenuIcon />
          </button>
          <span className="flex flex-1 lg:hidden">
            <Link to="/projects" className="inline-flex size-11 items-center justify-center">
              <Logo label={t('nav.khatetHome')} />
            </Link>
          </span>
          <span className="hidden flex-1 lg:block" />
          <LanguageToggle />
          <NotificationsButton />
        </header>
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 px-4 py-6 lg:p-8">
          {/* A new page settles in with a short fade; opening a task keeps the page still. */}
          <div key={pageKey} className="page-enter">
            <Outlet />
          </div>
        </main>
      </div>
      <SignOutDialog open={confirmSignOut} onClose={() => setConfirmSignOut(false)} />
      {demo && <ProductTour />}
    </div>
  )
}
