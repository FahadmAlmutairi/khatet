import { useMembers } from '../../api/hooks.js'

// The assignees of a task as { id, username }, for avatars.
export function useAssignees(projectId) {
  const members = useMembers(projectId)
  const names = new Map((members.data?.members ?? []).map((member) => [member.userId, member.username]))
  return (task) => task.assigneeIds.map((id) => ({ id, username: names.get(id) ?? 'unknown' }))
}
