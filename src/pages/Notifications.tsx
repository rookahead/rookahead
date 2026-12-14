import { useState } from 'react'
import { AnnouncementDialog, NotificationList, NotifySettings } from '../components/Notifications'
import { PageHeader } from '../components/PageHeader'
import type { Announcement } from '../lib/news'
import type { NotifyKind } from '../lib/settings'

/** The bell's list as a page: /notifications, from Home's bar on a phone. */
export function NotificationsPage({ notifyOff }: { notifyOff: NotifyKind[] }) {
  const [reading, setReading] = useState<{ item: Announcement; from: DOMRect } | null>(null)
  return (
    <div className="news-page">
      <PageHeader phoneOnly centred back="/" phoneTitle="Notifications">
        <NotifySettings />
      </PageHeader>
      <section className="home-card" aria-labelledby="news-head">
        <h1 id="news-head">Notifications</h1>
        <NotificationList off={notifyOff} onAnnouncement={(item, from) => setReading({ item, from })} />
      </section>
      {reading && <AnnouncementDialog {...reading} onClose={() => setReading(null)} />}
    </div>
  )
}
