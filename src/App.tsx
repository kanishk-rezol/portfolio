import { useEffect, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Award,
  BrainCircuit,
  BriefcaseBusiness,
  CalendarDays,
  Cloud,
  Code2,
  Database,
  Download,
  Github,
  GraduationCap,
  Linkedin,
  Mail,
  MapPin,
  Menu,
  Moon,
  Server,
  Sun,
  TerminalSquare,
  ArrowUp,
  X,
} from 'lucide-react'
import ScrollHero from './components/ScrollHero'
import PortfolioTerminal from './components/PortfolioTerminal'
import { Globe } from './components/Globe'
// import ParticlePortrait from './components/ParticlePortrait'
import MiniMeOverlay from './components/MiniMeOverlay'
import { PetEngine } from './minime/pet'
import ShooterSection from './components/ShooterSection'
import './App.css'

const experience = [
  {
    company: 'Stitch',
    role: 'Backend Engineer',
    period: 'Dec 2025 — Present',
    summary:
      'Engineering backend infrastructure for core fintech products and financial-data workflows.',
    points: [
      'Engineer Go microservices with the Kratos framework for loans, transactions, ledgers, cards, and payments, exposing REST APIs for core fintech workflows.',
      'Execute large-scale financial-data migrations with Python and FastAPI while preserving ledger accuracy, transaction integrity, and consistency across systems.',
      'Deploy and maintain services on GCP Compute Engine using Nginx and PostgreSQL; optimize SQL queries and backend workflows for reliable transaction processing.',
      'Implement ClickHouse analytics workloads and Metabase dashboards for financial reporting and operational monitoring.',
    ],
    stack: ['Go', 'Kratos', 'FastAPI', 'PostgreSQL', 'ClickHouse', 'Metabase', 'GCP', 'Nginx'],
  },
  {
    company: 'HAWC',
    role: 'Application Developer & Cloud Engineer · Full-time',
    period: 'Jul 2025 — Jan 2026',
    summary:
      'Building LMS applications, real-time media infrastructure, AI learning tools, and cloud delivery systems.',
    points: [
      'Develop Python/FastAPI and Node.js microservices with React and React Native frontends for an LMS, integrating REST APIs, Redis, WebSockets, dashboards, automation, student testing, AI-powered 3D builders, and question-answer generation.',
      'Build LiveKit/WebRTC video conferencing with multi-video switching and multi-channel streaming to the LMS, YouTube, and Twitch, including independent one-click destination controls.',
      'Engineer a Dockerized, Redis-backed video service for recording live classes; provision AWS EC2 and S3, configure Nginx and RDP access, and implement Jenkins CI/CD pipelines.',
    ],
    stack: ['FastAPI', 'Node.js', 'React', 'React Native', 'Redis', 'LiveKit', 'WebRTC', 'AWS', 'Docker', 'Jenkins'],
  },
  {
    company: 'WovvTech',
    role: 'Data Science Intern',
    period: 'Jun 2025 — Nov 2025',
    summary:
      'Created dependable data-collection pipelines for structured downstream analysis.',
    points: [
      'Built Python scraping scripts to collect structured data from multiple external sources.',
      'Automated dataset cleaning, organization, and storage while improving collection reliability.',
    ],
    stack: ['Python', 'Data scraping', 'Automation', 'Data pipelines'],
  },
]

type Project = {
  index: string
  title: string
  category: string
  description: string
  stack: string[]
  accent: string
  image: string
  href?: string
}

const projects: Project[] = [
  {
    index: '01',
    title: 'Arreena',
    category: 'WebRTC / SFU infrastructure',
    description:
      'An enterprise-grade video conferencing platform with a custom Python SFU, FastAPI control plane, anonymous Snowflake-ID sessions, Coturn traversal, and real-time WebSocket chat.',
    stack: ['WebRTC', 'Python', 'aiortc', 'FastAPI', 'React', 'TypeScript', 'Coturn'],
    accent: 'blue',
    image: '/assets/project-arreena.webp',
    href: 'https://github.com/kanishk-rezol/Arreena',
  },
  {
    index: '02',
    title: 'Multilingual Real Estate Voice Consultant',
    category: 'Voice AI / Real-time systems',
    description:
      'A multilingual React voice interface and FastAPI WebSocket gateway with structured conversation state, ASR, silence detection, VAD, barge-in, and guarded Ollama Cloud responses.',
    stack: ['React', 'FastAPI', 'WebSockets', 'Ollama Cloud', 'ASR', 'VAD'],
    accent: 'cyan',
    image: '/assets/project-voice-agent.webp',
    href: 'https://github.com/kanishk-rezol/Voice_agent',
  },
  {
    index: '03',
    title: 'Auto Job Resume Platform',
    category: 'Agentic AI / Recruitment workspace',
    description:
      'A multi-agent recruitment platform that coordinates job discovery, resume matching, guarded ATS document generation, recruiter research, scheduling, MCP integrations, and application tracking.',
    stack: ['FastAPI', 'PostgreSQL', 'React', 'Multi-agent AI', 'MCP', 'Ollama'],
    accent: 'violet',
    image: '/assets/project-auto-resume.webp',
    href: 'https://github.com/kanishk-rezol/auto_job_resume',
  },
  {
    index: '04',
    title: 'AI-Powered Course Enrollment Platform',
    category: 'Education AI / RAG assistant',
    description:
      'Course-enrollment APIs and an AI study assistant that chunks chapter PDFs, creates vector embeddings, retrieves relevant context, and answers students’ questions.',
    stack: ['Python', 'JavaScript', 'Embeddings', 'Vector search', 'RAG'],
    accent: 'amber',
    image: '/assets/case-course-enrollment.webp',
  },
  {
    index: '05',
    title: 'Abusive & Offensive Text Classification',
    category: 'NLP research / Model evaluation',
    description:
      'Trained and evaluated four transformer architectures using a shared model across abusive and offensive content categories, with strategies designed to reduce catastrophic forgetting.',
    stack: ['BERT', 'RoBERTa', 'ALBERT', 'DistilBERT', 'Python'],
    accent: 'blue',
    image: '/assets/case-nlp.webp',
  },
  {
    index: '06',
    title: 'PDF RAG Chatbot with Ollama',
    category: 'Local AI / Document intelligence',
    description:
      'A FastAPI RAG chatbot that ingests PDFs, generates embeddings and vector representations, retrieves relevant context, and supports follow-up questions through a frontend interface.',
    stack: ['FastAPI', 'Ollama', 'RAG', 'Embeddings', 'Vector search'],
    accent: 'violet',
    image: '/assets/archive-chatbot.webp',
  },
  {
    index: '07',
    title: 'Smart Vision Assistive Stick',
    category: 'Computer vision / Assistive IoT',
    description:
      'An assistive stick using YOLO object detection for obstacles, ultrasonic distance sensing, and cellular emergency alerts—supported by a published research paper.',
    stack: ['YOLO', 'Python', 'Ultrasonic sensor', 'Cellular IoT', 'Research'],
    accent: 'amber',
    image: '/assets/case-accessibility.webp',
  },
]

const archiveProjects = [
  { title: 'Miles Morales 3D Webpage', type: '3D Web Experience', image: '/assets/archive-3d-web.webp', href: 'https://github.com/kanishk-rezol/Spiderman' },
  { title: 'Anime Watching App', type: 'React Application', image: '/assets/archive-anime-app.webp', href: 'https://github.com/kanishk-rezol/animeapp' },
  { title: 'Recipe Finder', type: 'API Product', image: '/assets/archive-recipe-finder.webp', href: 'https://github.com/kanishk-rezol/Recipe-finder' },
  { title: 'Instagram Clone', type: 'Frontend Study', image: '/assets/archive-ui-studies.webp', href: 'https://github.com/kanishk-rezol/insta-clone' },
  { title: 'Chatbot', type: 'Python Project', image: '/assets/archive-chatbot.webp', href: 'https://github.com/kanishk-rezol/ChatBot' },
  { title: 'LGBTQ+ Survey Analysis', type: 'Data Analysis', image: '/assets/archive-survey-analysis.webp', href: 'https://github.com/kanishk-rezol/LGBTQ-Review-analysis' },
]

const skillGroups = [
  {
    icon: Server,
    title: 'Backend',
    description: 'Services designed for reliability, clear boundaries, and real-world operations.',
    skills: ['Go', 'Python', 'Kratos', 'FastAPI', 'Node.js', 'REST APIs', 'Microservices'],
  },
  {
    icon: Cloud,
    title: 'Cloud & Infrastructure',
    description: 'Deployments and infrastructure that keep applications secure and maintainable.',
    skills: ['GCP', 'AWS', 'Docker', 'Nginx', 'Linux', 'Git'],
  },
  {
    icon: Database,
    title: 'Data Systems',
    description: 'Transactional, analytical, and migration workflows with data integrity in mind.',
    skills: ['PostgreSQL', 'ClickHouse', 'SQL', 'Metabase', 'Data migration'],
  },
  {
    icon: Code2,
    title: 'Product Engineering',
    description: 'Supporting interfaces and tools that make backend capabilities useful to people.',
    skills: ['TypeScript', 'JavaScript', 'React', 'React Native', 'Java'],
  },
]

type Theme = 'light' | 'dark'

function Navigation({ theme, onToggleTheme }: { theme: Theme; onToggleTheme: () => void }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [activeSection, setActiveSection] = useState('home')

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    const ids = ['home', 'work', 'experience', 'stack', 'about', 'contact']
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]
        if (visible) setActiveSection(visible.target.id)
      },
      { rootMargin: '-25% 0px -60%', threshold: [0, 0.2, 0.6] },
    )
    ids.forEach((id) => {
      const section = document.getElementById(id)
      if (section) observer.observe(section)
    })
    return () => observer.disconnect()
  }, [])

  const closeMenu = () => setMenuOpen(false)
  const links = [['Work', '#work'], ['Experience', '#experience'], ['Stack', '#stack'], ['About', '#about']]

  return (
    <header className={`site-nav ${scrolled ? 'site-nav--scrolled' : ''}`}>
      <div className="m3-toolbar">
        <a className="brand" href="#home" onClick={closeMenu} aria-label="Kanishk P, home">
          <span className="brand-mark">KP</span>
          <span className="brand-name"><b>Kanishk</b><small>Backend Engineer</small></span>
        </a>

        <nav className={`nav-links ${menuOpen ? 'nav-links--open' : ''}`} aria-label="Main navigation">
          {links.map(([label, href]) => {
            const id = href.slice(1)
            return <a key={href} href={href} onClick={closeMenu} aria-current={activeSection === id ? 'page' : undefined}>{label}</a>
          })}
          <a className="nav-contact" href="#contact" onClick={closeMenu} aria-current={activeSection === 'contact' ? 'page' : undefined}>Let's talk <ArrowUpRight size={15} /></a>
        </nav>

        <div className="toolbar-actions">
          <button
            className="toolbar-icon theme-toggle"
            type="button"
            onClick={onToggleTheme}
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
            title={`${theme === 'light' ? 'Dark' : 'Light'} mode`}
          >
            {theme === 'light' ? <Moon size={19} /> : <Sun size={19} />}
          </button>
          <a className="toolbar-icon" href="/assets/Kanishk-P-Resume.pdf" target="_blank" rel="noreferrer" aria-label="Open Kanishk's résumé" title="Résumé"><Download size={19} /></a>
          <button className="menu-button toolbar-icon" type="button" aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>{menuOpen ? <X /> : <Menu />}</button>
        </div>
      </div>
    </header>
  )
}

function SectionHeading({ eyebrow, title, copy }: { eyebrow: string; title: string; copy?: string }) {
  return (
    <div className="section-heading reveal">
      <p className="eyebrow"><span />{eyebrow}</p>
      <h2>{title}</h2>
      {copy && <p className="section-copy">{copy}</p>}
    </div>
  )
}

function MiniMeDockIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6.5 11.5C5 10.6 4.5 8.6 5.6 7.2c.6-.7 1.4-1 2.2-1C8.3 4.6 9.9 3.5 12 3.5c2.2 0 3.9 1.2 4.3 2.9.9.1 1.7.5 2.2 1.3.9 1.4.4 3.2-1 4" />
      <path d="M7.5 11v3.2c0 2.8 2 5 4.5 5s4.5-2.2 4.5-5V11" />
      <circle cx="10.2" cy="12.5" r="0.8" fill="currentColor" stroke="none" />
      <circle cx="13.8" cy="12.5" r="0.8" fill="currentColor" stroke="none" />
      <path d="M10.2 15.8c.9.5 2.7.5 3.6 0" />
    </svg>
  )
}

function ExpressiveDock({
  miniMeActive,
  onToggleMiniMe,
}: {
  miniMeActive: boolean
  onToggleMiniMe: () => void
}) {
  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  return (
    <aside className="expressive-dock" aria-label="Quick actions">
      <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} aria-label="Back to top" title="Back to top"><ArrowUp size={19} /></button>
      <button
        type="button"
        className={`expressive-dock__minime ${miniMeActive ? 'is-active' : ''}`}
        onClick={onToggleMiniMe}
        aria-label={miniMeActive ? 'Hide Mini Me' : 'Summon Mini Me'}
        aria-pressed={miniMeActive}
        title={miniMeActive ? 'Hide Mini Me' : 'Summon Mini Me'}
      >
        <MiniMeDockIcon />
      </button>
      <button type="button" onClick={() => scrollTo('terminal')} aria-label="Go to terminal section" title="Terminal"><TerminalSquare size={19} /></button>
      <a className="expressive-dock__primary" href="mailto:kanishkpalanisamy002@gmail.com" aria-label="Email Kanishk" title="Email"><Mail size={20} /></a>
    </aside>
  )
}

function App() {
  const [activeProject, setActiveProject] = useState(0)
  const [miniMePref, setMiniMePref] = useState<boolean | null>(null)
  const [pastHero, setPastHero] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(false)
  const miniMeEngineRef = useRef<PetEngine | null>(null)
  const terminalHopDoneRef = useRef(false)
  const [theme, setTheme] = useState<Theme>(() => {
    const savedTheme = window.localStorage.getItem('portfolio-theme')
    if (savedTheme === 'light' || savedTheme === 'dark') return savedTheme
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  })

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReducedMotion(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    const updateHero = () => {
      const hero = document.getElementById('home')
      if (!hero) {
        setPastHero(true)
        return
      }
      const rect = hero.getBoundingClientRect()
      setPastHero(rect.bottom <= window.innerHeight * 0.9)
    }
    updateHero()
    window.addEventListener('scroll', updateHero, { passive: true })
    window.addEventListener('resize', updateHero)
    return () => {
      window.removeEventListener('scroll', updateHero)
      window.removeEventListener('resize', updateHero)
    }
  }, [])

  const miniMeVisible = miniMePref !== null ? miniMePref : pastHero && !reducedMotion

  const handleToggleMiniMe = () => {
    setMiniMePref((current) => {
      const currentlyShown = current !== null ? current : pastHero && !reducedMotion
      return !currentlyShown
    })
  }

  const handleMiniMeTerminalCommand = (subcommand: string): string => {
    if (subcommand === 'hide' || subcommand === 'off') {
      setMiniMePref(false)
      return 'Mini Me went back to Ghostty.'
    }
    if (subcommand === 'show' || subcommand === 'on') {
      setMiniMePref(true)
      window.setTimeout(() => {
        miniMeEngineRef.current?.triggerCommand('dance')
      }, 60)
      return 'Mini Me has joined the page!'
    }
    setMiniMePref(true)
    if (miniMeEngineRef.current) {
      return miniMeEngineRef.current.triggerCommand(subcommand)
    }
    window.setTimeout(() => {
      miniMeEngineRef.current?.triggerCommand(subcommand)
    }, 60)
    return `Mini Me activated: ${subcommand}`
  }

  const handleTerminalFocus = () => {
    if (!miniMeVisible || terminalHopDoneRef.current) return
    const engine = miniMeEngineRef.current
    if (!engine || engine.homeWindow === 'terminal' || engine.state !== 'walking') return
    terminalHopDoneRef.current = true
    engine.hopToPerch('terminal')
  }

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    window.localStorage.setItem('portfolio-theme', theme)
  }, [theme])

  useEffect(() => {
    if (!window.location.hash) return
    const id = window.location.hash.slice(1)
    const timer = window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ block: 'start' })
      document.querySelectorAll<HTMLElement>('.reveal').forEach((element) => element.classList.add('is-visible'))
    }, 250)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    const elements = Array.from(document.querySelectorAll<HTMLElement>('.reveal'))
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((entry) => entry.isIntersecting && entry.target.classList.add('is-visible')),
      { threshold: 0.12 },
    )
    elements.forEach((element) => observer.observe(element))
    return () => observer.disconnect()
  }, [])

  return (
    <div className="site-shell">
      <Navigation theme={theme} onToggleTheme={() => setTheme((current) => current === 'light' ? 'dark' : 'light')} />
      <main>
        <ScrollHero />

        <section className="globe-section" aria-labelledby="globe-title">
          <div className="globe-section__inner section-wrap reveal">
            <div className="globe-section__copy">
              <p className="eyebrow"><span />Built without borders</p>
              <h2 id="globe-title">From Coimbatore to the cloud.</h2>
              <p>
                I build systems designed to travel—multilingual interfaces, distributed APIs,
                and AI products that connect people, data, and ideas across regions.
              </p>
              <div className="globe-coordinates">
                <span>11.0168° N</span><span>76.9558° E</span><span>DRAG TO EXPLORE</span>
              </div>
            </div>
            <div className="globe-stage">
              <div className="globe-orbit globe-orbit--one" />
              <div className="globe-orbit globe-orbit--two" />
              <Globe theme={theme} />
              <span className="globe-label globe-label--home">COIMBATORE / HOME</span>
              <span className="globe-label globe-label--network">GLOBAL / NETWORK</span>
            </div>
          </div>
        </section>

        <section className="snapshot section-wrap" aria-label="Engineering snapshot">
          <div className="snapshot-intro reveal">
            <p className="eyebrow"><span />Engineering snapshot</p>
            <p className="snapshot-lead">
              I work mostly on backend services, data-heavy products, and practical AI features.
            </p>
          </div>
          <div className="snapshot-grid">
            {[
              [BriefcaseBusiness, 'Fintech systems', 'APIs and services across loans, payments, transactions, cards, and ledgers.'],
              [Cloud, 'Cloud infrastructure', 'Production deployments on GCP and AWS with Docker, Nginx, and Linux.'],
              [BrainCircuit, 'AI & data workflows', 'Practical automation, migration pipelines, NLP, analytics, and computer vision.'],
            ].map(([Icon, title, copy], index) => {
              const ItemIcon = Icon as typeof Server
              return (
                <article className="snapshot-card m3-depth reveal" data-minime-perch={`snapshot-${index}`} style={{ '--delay': `${index * 90}ms` } as React.CSSProperties} key={title as string}>
                  <span className="icon-box"><ItemIcon size={22} /></span>
                  <h3>{title as string}</h3>
                  <p>{copy as string}</p>
                </article>
              )
            })}
          </div>
        </section>

        <section id="experience" className="experience section-wrap">
          <SectionHeading
            eyebrow="Experience"
            title="What I’ve been working on."
            copy="My recent work spans fintech backends, product development, cloud deployments, and data automation."
          />
          <div className="timeline">
            {experience.map((job, index) => (
              <article className="timeline-item reveal" key={job.company} style={{ '--delay': `${index * 80}ms` } as React.CSSProperties}>
                <div className="timeline-marker"><span>{String(index + 1).padStart(2, '0')}</span></div>
                <div className="timeline-meta">
                  <p><CalendarDays size={15} />{job.period}</p>
                  <h3>{job.role}</h3>
                  <h4>{job.company}</h4>
                </div>
                <div className="timeline-body">
                  <p className="job-summary">{job.summary}</p>
                  <ul>{job.points.map((point) => <li key={point}>{point}</li>)}</ul>
                  <div className="tag-list">{job.stack.map((item) => <span key={item}>{item}</span>)}</div>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section id="work" className="work-section">
          <div className="section-wrap">
            <SectionHeading
              eyebrow="Selected work"
              title="Projects I’ve built and researched."
              copy="Seven projects across real-time communications, voice AI, multi-agent recruitment automation, RAG, NLP research, education, and assistive technology."
            />
            <div className="project-showcase reveal">
              <div className="project-list" role="list" aria-label="Selected projects">
              {projects.map((project, index) => (
                <button
                  type="button"
                  role="listitem"
                  className={`project-list-item ${activeProject === index ? 'is-active' : ''}`}
                  key={project.title}
                  onMouseEnter={() => setActiveProject(index)}
                  onFocus={() => setActiveProject(index)}
                  onClick={() => setActiveProject(index)}
                  aria-pressed={activeProject === index}
                >
                  <span>{project.index}</span>
                  <strong>{project.title}</strong>
                  <small>{project.category}</small>
                  <ArrowUpRight size={18} />
                </button>
              ))}
              </div>

              <article className={`project-preview project-preview--${projects[activeProject].accent}`} data-minime-perch="project-preview" aria-live="polite">
                <div className="project-preview-image">
                  <img
                    key={projects[activeProject].image}
                    src={projects[activeProject].image}
                    alt={`${projects[activeProject].title} project cover`}
                  />
                  <span className="project-image-shade" />
                  <span className="project-preview-number">{projects[activeProject].index}</span>
                </div>
                <div className="project-preview-copy">
                  <p className="project-category">{projects[activeProject].category}</p>
                  <h3>{projects[activeProject].title}</h3>
                  <p>{projects[activeProject].description}</p>
                  <div className="tag-list">
                    {projects[activeProject].stack.map((item) => <span key={item}>{item}</span>)}
                  </div>
                  {projects[activeProject].href && (
                    <a className="project-repo-link" href={projects[activeProject].href} target="_blank" rel="noreferrer">
                      View repository <Github size={16} /><ArrowUpRight size={15} />
                    </a>
                  )}
                </div>
              </article>
            </div>
            <a className="text-link reveal" href="https://github.com/kanishk-rezol" target="_blank" rel="noreferrer">
              Explore more on GitHub <ArrowUpRight size={17} />
            </a>

            <div className="archive-heading reveal">
              <div><p className="eyebrow"><span />More work</p><h3>Additional projects.</h3></div>
              <p>Projects covering frontend development, APIs, data analysis, and interactive web design.</p>
            </div>
            <div className="archive-grid">
              {archiveProjects.map((project, index) => (
                <a className="archive-card m3-depth reveal" href={project.href} target="_blank" rel="noreferrer" key={project.title} style={{ '--delay': `${(index % 3) * 70}ms` } as React.CSSProperties}>
                  <div className="archive-image"><img src={project.image} alt={`${project.title} project preview`} loading="lazy" /></div>
                  <div className="archive-info"><div><span>{project.type}</span><h4>{project.title}</h4></div><ArrowUpRight size={18} /></div>
                </a>
              ))}
            </div>
          </div>
        </section>

        <section id="stack" className="stack section-wrap">
          <SectionHeading
            eyebrow="Technical stack"
            title="Tools I use day to day."
            copy="Grouped by where I use them rather than by arbitrary proficiency scores."
          />
          <div className="stack-grid">
            {skillGroups.map(({ icon: Icon, title, description, skills }, index) => (
              <article className="stack-card m3-depth reveal" data-minime-perch={`stack-${index}`} key={title} style={{ '--delay': `${index * 80}ms` } as React.CSSProperties}>
                <div className="stack-card-heading"><span className="icon-box"><Icon size={22} /></span><span>0{index + 1}</span></div>
                <h3>{title}</h3>
                <p>{description}</p>
                <div className="skill-list">{skills.map((skill) => <span key={skill}>{skill}</span>)}</div>
              </article>
            ))}
          </div>
        </section>

        <section id="about" className="about-section">
          <div className="section-wrap about-grid">
            <div className="about-copy reveal">
              <p className="eyebrow"><span />About me</p>
              <h2>A little about me.</h2>
              <p>
                I’m a software engineer based in Chennai. I started with data automation and application development, and now spend most of my time building backend services for financial products.
              </p>
              <p>
                I enjoy debugging difficult workflows, improving service boundaries, and making software easier to operate. I’m interested in backend, AI, infrastructure, and cloud engineering roles.
              </p>
              <div className="location"><MapPin size={18} />Chennai, Tamil Nadu, India</div>
            </div>
            <div className="about-side">
              <div className="credential-list" data-minime-perch="credentials">
              <article className="credential reveal">
                <GraduationCap size={24} />
                <div><span>2022 — 2025</span><h3>B.E. Computer Science</h3><p>Kongu Engineering College, Erode</p></div>
              </article>
              <article className="credential reveal">
                <GraduationCap size={24} />
                <div><span>2019 — 2022</span><h3>Diploma in Computer Science</h3><p>PSG Polytechnic College, Coimbatore</p></div>
              </article>
              <article className="credential credential--award reveal">
                <Award size={24} />
                <div><span>Achievement</span><h3>Best Project Award</h3><p>IoT Accessibility System</p></div>
              </article>
              </div>
            </div>
          </div>
        </section>

        <PortfolioTerminal
          onMiniMeCommand={handleMiniMeTerminalCommand}
          onTerminalFocus={handleTerminalFocus}
        />

        {/* <ParticlePortrait /> */}
        <ShooterSection />

        <section id="contact" className="contact section-wrap">
          <div className="contact-panel reveal" data-minime-perch="contact-panel">
            <div className="contact-glow" />
            <p className="eyebrow"><span />Contact</p>
            <h2>Let’s talk.</h2>
            <p className="contact-copy">If you’re hiring for backend, AI, infrastructure, or cloud work, I’d be happy to hear from you.</p>
            <div className="contact-actions">
              <a className="button button--primary" href="mailto:kanishkpalanisamy002@gmail.com">Start a conversation <Mail size={18} /></a>
              <a className="button button--ghost" href="/assets/Kanishk-P-Resume.pdf" target="_blank" rel="noreferrer">View résumé <Download size={18} /></a>
            </div>
            <div className="social-links">
              <a href="https://github.com/kanishk-rezol" target="_blank" rel="noreferrer"><Github size={18} />GitHub <ArrowUpRight size={14} /></a>
              <a href="https://www.linkedin.com/in/kanishk-p-185256287/" target="_blank" rel="noreferrer"><Linkedin size={18} />LinkedIn <ArrowUpRight size={14} /></a>
              <a href="mailto:kanishkpalanisamy002@gmail.com"><Mail size={18} />Email <ArrowRight size={14} /></a>
            </div>
          </div>
        </section>
      </main>

      <ExpressiveDock
        miniMeActive={miniMeVisible}
        onToggleMiniMe={handleToggleMiniMe}
      />

      <MiniMeOverlay
        visible={miniMeVisible}
        theme={theme}
        reducedMotion={reducedMotion}
        engineRef={miniMeEngineRef}
      />

      <footer className="footer section-wrap">
        <a className="brand" href="#home"><span className="brand-mark">KP</span><span className="brand-name">Kanishk P</span></a>
        <p>Designed and engineered with intention.</p>
        <a href="#home">Back to top <ArrowDown className="footer-arrow" size={15} /></a>
      </footer>
    </div>
  )
}

export default App
