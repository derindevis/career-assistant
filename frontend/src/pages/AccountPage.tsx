import ChangePasswordCard from '../components/ChangePasswordCard'
import PageHero from '../components/PageHero'

type AccountPageProps = {
  account: string
  sessionExpiresAt: number | null
  onSessionRefreshed: (expiresAtMs: number) => void
}

export default function AccountPage({ account, sessionExpiresAt, onSessionRefreshed }: AccountPageProps) {
  return (
    <section className="page workspace-page" aria-labelledby="account-page-title">
      <PageHero
        titleId="account-page-title"
        eyebrow="Account"
        title={`Signed in as ${account}`}
        description={sessionExpiresAt === null
          ? 'Your session is active on this device.'
          : `This session is valid until ${new Date(sessionExpiresAt).toLocaleString()}.`}
        panelTitle="Session snapshot"
        points={[
          { label: 'Account', value: account, tone: 'good' },
          {
            label: 'Session status',
            value: sessionExpiresAt === null ? 'Active on this device' : `Valid until ${new Date(sessionExpiresAt).toLocaleString()}`,
          },
          { label: 'Protection', value: 'Password protected', tone: 'good' },
        ]}
        panelFooter="Changing your password signs out every other session that uses your account."
      />

      <div className="workspace-stack">
        <ChangePasswordCard onSessionRefreshed={onSessionRefreshed} />
      </div>
    </section>
  )
}
