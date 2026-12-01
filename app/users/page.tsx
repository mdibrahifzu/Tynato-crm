'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'

import { supabase } from '../lib/supabase'
import { apiFetch } from '../lib/api'


interface AdminUser {
  id: string
  email: string
  full_name: string
  role: string
  is_active: boolean
  created_at: string
}


interface Team {
  team_id: string
  team_name: string
  owner_id: string
  plan: string
  member_limit: number
  search_limit: number
  searches_used: number
  team_role: 'leader' | 'member'
}


interface TeamMember {
  id: string
  member_email: string
  member_id: string | null
  role: 'leader' | 'member'
  status: string
  created_at: string
  full_name?: string | null
}


interface Invitation {
  id: string
  team_id: string
  team_name: string
  member_email: string
  status: string
  created_at: string
}


export default function UsersPage() {
  const router = useRouter()

  const [loading, setLoading] = useState(true)

  const [isAdmin, setIsAdmin] = useState(false)

  // Admin data
  const [users, setUsers] = useState<AdminUser[]>([])

  // Team data
  const [team, setTeam] = useState<Team | null>(null)
  const [members, setMembers] = useState<TeamMember[]>([])
  const [invitations, setInvitations] = useState<Invitation[]>([])

  const [teamName, setTeamName] = useState('')
  const [memberEmail, setMemberEmail] = useState('')

  const [creatingTeam, setCreatingTeam] = useState(false)
  const [sendingInvite, setSendingInvite] = useState(false)


  useEffect(() => {
    loadPage()
  }, [])


  async function loadPage() {
  try {
    setLoading(true)

    const {
      data: { session },
      error: sessionError,
    } = await supabase.auth.getSession()

    if (sessionError) {
      console.error(
        'Failed to restore session:',
        sessionError,
      )

      router.replace('/login')
      return
    }

    if (!session?.user) {
      router.replace('/login')
      return
    }

    const {
      data: profile,
      error: profileError,
    } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', session.user.id)
      .single()

    if (profileError) {
      console.error(
        'Failed to load profile:',
        profileError,
      )

      router.replace('/dashboard')
      return
    }

    if (profile?.role === 'admin') {
      setIsAdmin(true)

      await loadAdminUsers()

      return
    }

    setIsAdmin(false)

    await loadTeamData()
  } catch (error) {
    console.error(
      'Users page error:',
      error,
    )

    /*
     * Only redirect when authentication is actually
     * unavailable. Do not redirect because one
     * secondary API request failed.
     */
    if (
      error instanceof Error &&
      error.message.includes('401')
    ) {
      router.replace('/login')
    }
  } finally {
    setLoading(false)
  }
}


  async function loadAdminUsers() {
    const {
      data,
      error,
    } = await supabase
      .from('profiles')
      .select('*')
      .order('created_at', {
        ascending: false,
      })


    if (error) {
      console.error(
        'Failed to load users:',
        error
      )

      alert(error.message)
      return
    }


    setUsers(data || [])
  }


  async function loadTeamData() {
    try {
      const teamResponse = await apiFetch(
        '/team/me'
      )

      if (!teamResponse.ok) {
        throw new Error(
          `Failed to load team: ${teamResponse.status}`
        )
      }


      const teamData =
        await teamResponse.json()


      if (
        !teamData.has_team ||
        !teamData.team
      ) {
        setTeam(null)
        setMembers([])

        await loadInvitations()

        return
      }


setTeam(teamData.team)

if (teamData.team.team_role === 'leader') {
  await loadMembers()
}

await loadInvitations()
    } catch (error) {
      console.error(
        'Failed to load team data:',
        error
      )
    }
  }


  async function loadMembers() {
    const response = await apiFetch(
      '/team/members'
    )

    if (!response.ok) {
      throw new Error(
        `Failed to load members: ${response.status}`
      )
    }

    const data = await response.json()

    setMembers(data || [])
  }


  async function loadInvitations() {
  try {
    const response = await apiFetch(
      '/team/invitations'
    )

    const data =
      await response.json().catch(() => null)

    if (response.status === 401) {
      /*
       * Authentication is handled centrally.
       * Do not crash the whole Users page here.
       */
      setInvitations([])
      return
    }

    if (!response.ok) {
      throw new Error(
        data?.detail ||
          `Failed to load invitations: ${response.status}`,
      )
    }

    setInvitations(
      Array.isArray(data)
        ? data
        : [],
    )
  } catch (error) {
    console.error(
      'Failed to load invitations:',
      error,
    )

    setInvitations([])
  }
}


  async function createTeam() {
    const name = teamName.trim()

    if (!name) {
      alert('Enter a team name.')
      return
    }


    try {
      setCreatingTeam(true)

      const response = await apiFetch(
        '/team',
        {
          method: 'POST',
          headers: {
            'Content-Type':
              'application/json',
          },
          body: JSON.stringify({
            name,
          }),
        }
      )


      const data =
        await response.json()


      if (!response.ok) {
        throw new Error(
          data?.detail ||
          'Failed to create team.'
        )
      }


      alert(
        'Team created successfully.'
      )

      setTeamName('')

      await loadTeamData()

    } catch (error: any) {
      console.error(error)

      alert(
        error?.message ||
        'Failed to create team.'
      )

    } finally {
      setCreatingTeam(false)
    }
  }


  async function inviteMember() {
    const email = memberEmail.trim()

    if (!email) {
      alert('Enter a member email.')
      return
    }


    try {
      setSendingInvite(true)

      const response = await apiFetch(
        '/team/members',
        {
          method: 'POST',
          headers: {
            'Content-Type':
              'application/json',
          },
          body: JSON.stringify({
            email,
          }),
        }
      )


      const data =
        await response.json()


      if (!response.ok) {
        const detail =
          data?.detail

        if (
          typeof detail === 'object' &&
          detail?.upgrade_required
        ) {
          alert(
            'Free member limit reached. Upgrade is required to add more members.'
          )
        } else {
          alert(
            typeof detail === 'string'
              ? detail
              : 'Failed to send invitation.'
          )
        }

        return
      }


      alert(
        'Invitation created successfully.'
      )

      setMemberEmail('')

      await loadTeamData()

    } catch (error) {
      console.error(error)

      alert(
        'Failed to send invitation.'
      )

    } finally {
      setSendingInvite(false)
    }
  }


  async function removeMember(
    membershipId: string
  ) {
    const confirmed =
      window.confirm(
        'Remove this team member?'
      )

    if (!confirmed) {
      return
    }


    try {
      const response = await apiFetch(
        `/team/members/${membershipId}`,
        {
          method: 'DELETE',
        }
      )


      const data =
        await response.json()


      if (!response.ok) {
        throw new Error(
          data?.detail ||
          'Failed to remove member.'
        )
      }


      await loadTeamData()

    } catch (error: any) {
      console.error(error)

      alert(
        error?.message ||
        'Failed to remove member.'
      )
    }
  }


  async function acceptInvitation(
    invitationId: string
  ) {
    try {
      const response =
        await apiFetch(
          `/team/invitations/${invitationId}/accept`,
          {
            method: 'POST',
          }
        )


      const data =
        await response.json()


      if (!response.ok) {
        throw new Error(
          data?.detail ||
          'Failed to accept invitation.'
        )
      }


      alert(
        'Invitation accepted.'
      )

      await loadTeamData()

    } catch (error: any) {
      console.error(error)

      alert(
        error?.message ||
        'Failed to accept invitation.'
      )
    }
  }


  async function rejectInvitation(
    invitationId: string
  ) {
    try {
      const response =
        await apiFetch(
          `/team/invitations/${invitationId}/reject`,
          {
            method: 'POST',
          }
        )


      const data =
        await response.json()


      if (!response.ok) {
        throw new Error(
          data?.detail ||
          'Failed to reject invitation.'
        )
      }


      await loadTeamData()

    } catch (error: any) {
      console.error(error)

      alert(
        error?.message ||
        'Failed to reject invitation.'
      )
    }
  }


  if (loading) {
    return (
      <div
        className="flex min-h-screen"
        style={{
          background: 'var(--bg-main)',
          color: 'var(--text-primary)',
        }}
      >
        <main className="min-w-0 flex-1 p-5 sm:p-7 lg:p-10">
          <div className="mx-auto max-w-7xl">
            <div className="mb-8 h-8 w-52 animate-pulse rounded-lg bg-[var(--bg-surface-muted)]" />
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="h-32 animate-pulse rounded-2xl bg-[var(--bg-card)]" />
              <div className="h-32 animate-pulse rounded-2xl bg-[var(--bg-card)]" />
            </div>
            <div className="mt-5 h-56 animate-pulse rounded-2xl bg-[var(--bg-card)]" />
          </div>
        </main>
      </div>
    )
  }

  // ======================================================
  // EXISTING ADMIN USERS PAGE
  // ======================================================

  if (isAdmin) {
    return (
      <div
        className="flex min-h-screen"
        style={{
          background: 'var(--bg-main)',
          color: 'var(--text-primary)',
        }}
      >

        <main className="min-w-0 flex-1 p-5 sm:p-7 lg:p-10">
          <div className="mx-auto max-w-7xl">
            <header className="mb-7 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p
                  className="text-xs font-semibold uppercase tracking-[0.16em]"
                  style={{ color: 'var(--accent)' }}
                >
                  Workspace administration
                </p>
                <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
                  Users Management
                </h1>
                <p className="mt-2 text-sm" style={{ color: 'var(--text-muted)' }}>
                  Review registered users, account roles and access status.
                </p>
              </div>

              <div
                className="inline-flex w-fit items-center gap-2 rounded-xl px-3.5 py-2 text-sm"
                style={{
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-soft)',
                  color: 'var(--text-muted)',
                }}
              >
                <span className="font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  {users.length}
                </span>
                Registered users
              </div>
            </header>

            <section
              className="overflow-hidden rounded-2xl"
              style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border-soft)',
              }}
            >
              <div className="border-b px-5 py-4 sm:px-6" style={{ borderColor: 'var(--border-soft)' }}>
                <h2 className="text-base font-semibold">All users</h2>
                <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                  Account information and current access state
                </p>
              </div>

              {users.length === 0 ? (
                <div className="px-6 py-14 text-center">
                  <p className="text-sm font-medium">No users found</p>
                  <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
                    Registered accounts will appear here.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] text-left text-sm">
                    <thead style={{ background: 'var(--bg-surface-muted)', color: 'var(--text-muted)' }}>
                      <tr>
                        <th className="px-5 py-3.5 font-medium sm:px-6">Name</th>
                        <th className="px-5 py-3.5 font-medium">Email</th>
                        <th className="px-5 py-3.5 font-medium">Role</th>
                        <th className="px-5 py-3.5 font-medium">Status</th>
                        <th className="px-5 py-3.5 font-medium">Created</th>
                      </tr>
                    </thead>
                    <tbody>
                      {users.map((user) => (
                        <tr
                          key={user.id}
                          className="border-t transition-colors hover:bg-[var(--bg-surface-muted)]"
                          style={{ borderColor: 'var(--border-soft)' }}
                        >
                          <td className="px-5 py-4 font-medium sm:px-6">
                            {user.full_name || '-'}
                          </td>
                          <td className="px-5 py-4" style={{ color: 'var(--text-muted)' }}>
                            {user.email}
                          </td>
                          <td className="px-5 py-4">
                            <span
                              className="inline-flex rounded-full px-2.5 py-1 text-xs font-medium capitalize"
                              style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                            >
                              {user.role}
                            </span>
                          </td>
                          <td className="px-5 py-4">
                            <span
                              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium"
                              style={{
                                background: user.is_active ? 'var(--success-soft)' : 'var(--danger-soft)',
                                color: user.is_active ? 'var(--success)' : 'var(--danger)',
                              }}
                            >
                              <span className="h-1.5 w-1.5 rounded-full" style={{ background: 'currentColor' }} />
                              {user.is_active ? 'Active' : 'Disabled'}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-5 py-4 text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                            {new Date(user.created_at).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </main>
      </div>
    )
  }

  // ======================================================
  // NORMAL USER TEAM PAGE
  // ======================================================

  return (
    <div
      className="flex min-h-screen"
      style={{
        background: 'var(--bg-main)',
        color: 'var(--text-primary)',
      }}
    >

      <main className="min-w-0 flex-1 p-5 sm:p-7 lg:p-10">
        <div className="mx-auto max-w-6xl">
          <header className="mb-8">
            <p
              className="text-xs font-semibold uppercase tracking-[0.16em]"
              style={{ color: 'var(--accent)' }}
            >
              Workspace
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
              Users &amp; Team
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6" style={{ color: 'var(--text-muted)' }}>
              Manage team membership, invitations and your available workspace limits.
            </p>
          </header>

          {/* INVITATIONS */}
          <section
            className="mb-6 rounded-2xl p-5 sm:p-6"
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-soft)',
            }}
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold sm:text-lg">Invitations</h2>
                <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
                  Invitations received from other teams
                </p>
              </div>
              <span
                className="rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums"
                style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                {invitations.length}
              </span>
            </div>

            {invitations.length === 0 ? (
              <div
                className="rounded-xl px-4 py-5 text-sm"
                style={{ background: 'var(--bg-surface)', color: 'var(--text-muted)' }}
              >
                No pending invitations.
              </div>
            ) : (
              <div className="space-y-3">
                {invitations.map((invitation) => (
                  <div
                    key={invitation.id}
                    className="flex flex-col gap-4 rounded-xl p-4 sm:flex-row sm:items-center sm:justify-between"
                    style={{
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border-soft)',
                    }}
                  >
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold">{invitation.team_name}</h3>
                      <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
                        Invitation received
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => acceptInvitation(invitation.id)}
                        className="crm-button-primary rounded-lg px-4 py-2.5 text-sm font-medium"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => rejectInvitation(invitation.id)}
                        className="crm-button-secondary rounded-lg px-4 py-2.5 text-sm font-medium"
                        style={{ color: 'var(--danger)' }}
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* NO TEAM */}
          {!team && (
            <section
              className="rounded-2xl p-5 sm:p-6"
              style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border-soft)',
              }}
            >
              <div className="max-w-2xl">
                <span
                  className="inline-flex rounded-full px-2.5 py-1 text-xs font-medium"
                  style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  Get started
                </span>
                <h2 className="mt-3 text-xl font-semibold">Create your team</h2>
                <p className="mt-2 text-sm leading-6" style={{ color: 'var(--text-muted)' }}>
                  Create a team workspace and become its team leader. You can invite members after setup.
                </p>

                <div className="mt-6 flex max-w-xl flex-col gap-3 sm:flex-row">
                  <input
                    type="text"
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="Enter a team name"
                    aria-label="Team name"
                    className="crm-input min-w-0 flex-1 rounded-xl px-4 py-3 text-sm"
                    style={{
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border-soft)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <button
                    type="button"
                    onClick={createTeam}
                    disabled={creatingTeam}
                    className="crm-button-primary inline-flex shrink-0 items-center justify-center rounded-xl px-5 py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {creatingTeam ? 'Creating...' : 'Create team'}
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* TEAM */}
          {team && (
            <>
              <section
                className="mb-6 rounded-2xl p-5 sm:p-6"
                style={{
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-soft)',
                }}
              >
                <div className="flex flex-col gap-6 xl:flex-row xl:items-start xl:justify-between">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em]" style={{ color: 'var(--text-muted)' }}>
                      Team workspace
                    </p>
                    <h2 className="mt-2 break-words text-xl font-semibold sm:text-2xl">
                      {team.team_name}
                    </h2>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span
                        className="rounded-full px-2.5 py-1 text-xs font-medium capitalize"
                        style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                      >
                        {team.team_role}
                      </span>
                      <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        Team role
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:min-w-[420px]">
                    {/* <div className="rounded-xl p-4" style={{ background: 'var(--bg-surface)' }}> */}
                      {/* <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Plan</p> */}
                      {/* <p className="mt-2 truncate text-base font-semibold capitalize">{team.plan}</p> */}
                    {/* </div> */}
                    {/* <div className="rounded-xl p-4" style={{ background: 'var(--bg-surface)' }}>
                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Searches used</p>
                      <p className="mt-2 text-base font-semibold tabular-nums">
                        {team.searches_used}
                        <span className="ml-1 text-xs font-normal" style={{ color: 'var(--text-muted)' }}>
                          / {team.search_limit}
                        </span>
                      </p>
                    </div> */}
                    {/* {team.team_role === 'leader' && (
                      <div className="col-span-2 rounded-xl p-4 sm:col-span-1" style={{ background: 'var(--bg-surface)' }}>
                        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Members</p>
                        <p className="mt-2 text-base font-semibold tabular-nums">
                          {members.filter(
                            (m) =>
                              m.role === 'member' &&
                              (m.status === 'active' || m.status === 'pending')
                          ).length}
                          <span className="ml-1 text-xs font-normal" style={{ color: 'var(--text-muted)' }}>
                            / {team.member_limit}
                          </span>
                        </p>
                      </div>
                    )} */}
                  </div>
                </div>
              </section>

              {/* MEMBERS — LEADER ONLY */}
              {team.team_role === 'leader' && (
                <section
                  className="rounded-2xl p-5 sm:p-6"
                  style={{
                    background: 'var(--bg-card)',
                    border: '1px solid var(--border-soft)',
                  }}
                >
                  <div className="mb-5 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      <h2 className="text-base font-semibold sm:text-lg">Team members</h2>
                      <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
                        Manage the people who have access to this team
                      </p>
                    </div>
                    <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {members.length} listed
                    </span>
                  </div>

                  {members.length === 0 ? (
                    <div
                      className="rounded-xl px-4 py-5 text-sm"
                      style={{ background: 'var(--bg-surface)', color: 'var(--text-muted)' }}
                    >
                      No team members to display yet. Invite someone using the form below.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {members.map((member) => (
                        <div
                          key={member.id}
                          className="flex flex-col gap-3 rounded-xl p-4 sm:flex-row sm:items-center sm:justify-between"
                          style={{
                            background: 'var(--bg-surface)',
                            border: '1px solid var(--border-soft)',
                          }}
                        >
                          <div className="flex min-w-0 items-start gap-3">
                            <div
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-semibold"
                              style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                              aria-hidden="true"
                            >
                              {(member.full_name || member.member_email || '?').charAt(0).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <p className="break-words text-sm font-semibold">
                                {member.full_name || member.member_email}
                              </p>
                              <p className="mt-1 break-all text-sm" style={{ color: 'var(--text-muted)' }}>
                                {member.member_email}
                              </p>
                              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                                <span className="capitalize">{member.role}</span>
                                <span aria-hidden="true">·</span>
                                <span className="capitalize">{member.status}</span>
                              </div>
                            </div>
                          </div>

                          {member.role === 'member' && (
                            <button
                              type="button"
                              onClick={() => removeMember(member.id)}
                              className="crm-button-secondary inline-flex w-full shrink-0 items-center justify-center rounded-lg px-4 py-2.5 text-sm font-medium sm:w-auto"
                              style={{ color: 'var(--danger)' }}
                            >
                              Remove member
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* INVITE — LEADER ONLY */}
                  <div className="mt-7 border-t pt-6" style={{ borderColor: 'var(--border-soft)' }}>
                    <h3 className="text-sm font-semibold">Invite a team member</h3>
                    <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
                      Send an invitation using the member's account email address.
                    </p>

                    <div className="mt-4 flex max-w-xl flex-col gap-3 sm:flex-row">
                      <input
                        type="email"
                        value={memberEmail}
                        onChange={(e) => setMemberEmail(e.target.value)}
                        placeholder="member@example.com"
                        aria-label="Member email address"
                        className="crm-input min-w-0 flex-1 rounded-xl px-4 py-3 text-sm"
                        style={{
                          background: 'var(--bg-surface)',
                          border: '1px solid var(--border-soft)',
                          color: 'var(--text-primary)',
                        }}
                      />
                      <button
                        type="button"
                        onClick={inviteMember}
                        disabled={sendingInvite}
                        className="crm-button-primary inline-flex shrink-0 items-center justify-center rounded-xl px-5 py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {sendingInvite ? 'Sending...' : 'Send invitation'}
                      </button>
                    </div>
                    <p className="mt-3 text-xs" style={{ color: 'var(--text-muted)' }}>
                      Your current plan allows up to {team.member_limit} members.
                    </p>
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  )
}
