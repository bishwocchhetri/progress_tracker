import { useEffect, useState } from 'react'
import { Quote } from 'lucide-react'

const QUOTES: { text: string; author: string }[] = [
  { text: 'Discipline is choosing between what you want now and what you want most.', author: 'Daily reminder' },
  { text: 'Success is the sum of small efforts, repeated day in and day out.', author: 'Robert Collier' },
  { text: "Don't watch the clock; do what it does. Keep going.", author: 'Sam Levenson' },
  { text: 'The secret of getting ahead is getting started.', author: 'Mark Twain' },
  { text: 'Small daily improvements are the key to staggering long-term results.', author: 'Robin Sharma' },
  { text: 'The expert in anything was once a beginner.', author: 'Helen Hayes' },
  { text: 'You do not rise to the level of your goals. You fall to the level of your systems.', author: 'James Clear' },
  { text: 'Focus is a superpower. Protect your attention and the results will follow.', author: 'Daily reminder' },
]

export function Motivation({ className = '', interval = 9000 }: { className?: string; interval?: number }) {
  const [index, setIndex] = useState(() => Math.floor(Math.random() * QUOTES.length))

  useEffect(() => {
    const id = window.setInterval(() => setIndex((value) => (value + 1) % QUOTES.length), interval)
    return () => window.clearInterval(id)
  }, [interval])

  const quote = QUOTES[index % QUOTES.length]

  return (
    <div className={`quote-box ${className}`} aria-live="polite">
      <Quote size={18} aria-hidden="true" />
      <div key={index} className="quote-anim">
        <p className="quote-text">“{quote.text}”</p>
        <p className="quote-author">{quote.author}</p>
      </div>
    </div>
  )
}
