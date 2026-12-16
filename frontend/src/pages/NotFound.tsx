import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'

import { EmptyState } from '../components/ui'

export function NotFound() {
  return (
    <div className="mx-auto max-w-xl py-16">
      <EmptyState
        icon={<Compass size={22} />}
        title="This page does not exist"
        description="The link may be old, or the page moved. Go back to the dashboard and continue from there."
        action={
          <Link to="/" className="btn btn-primary">
            Back to dashboard
          </Link>
        }
      />
    </div>
  )
}
