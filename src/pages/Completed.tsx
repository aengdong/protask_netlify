import { useEffect, useMemo, useState } from 'react'
import TaskRow from '../components/TaskRow'
import { supabase } from '../lib/supabase'
import { useNavOrder, useStore } from '../store/store'
import type { Task } from '../types'

const PAGE_SIZE = 500

export default function CompletedPage() {
  const tasks = useStore(s => s.tasks)
  const openDetail = useStore(s => s.openDetail)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [retry, setRetry] = useState(0)
  const [search, setSearch] = useState('')

  // 앱의 기본 로딩은 최근 30일의 완료 태스크만 포함하므로 이전 기록을 별도로 가져온다.
  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      setError(false)
      const cutoff = new Date(Date.now() - 30 * 86400_000).toISOString()
      const older: Task[] = []
      for (let offset = 0; ; offset += PAGE_SIZE) {
        const { data, error: queryError } = await supabase.from('tasks').select('*')
          .eq('status', 'done').lt('completed_at', cutoff).order('id')
          .range(offset, offset + PAGE_SIZE - 1)
        if (cancelled) return
        if (queryError) {
          setError(true)
          setLoading(false)
          return
        }
        older.push(...(data as Task[]))
        if (data.length < PAGE_SIZE) break
      }
      // 이미 스토어에 있는 값은 동기화 대기 중인 최신 수정일 수 있으므로 유지한다.
      useStore.setState(s => {
        const ids = new Set(s.tasks.map(t => t.id))
        return { tasks: [...s.tasks, ...older.filter(t => !ids.has(t.id))] }
      })
      setLoading(false)
    }
    void load()
    return () => { cancelled = true }
  }, [retry])

  const completed = useMemo(() => tasks.filter(t => t.status === 'done' && t.title.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))
    .sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? '') || b.created_at.localeCompare(a.created_at)), [tasks, search])
  useNavOrder(useMemo(() => completed.map(t => t.id), [completed]))

  return (
    <div className="mx-auto max-w-[760px] px-5 py-5">
      <div className="mb-4 flex items-baseline gap-3">
        <h1 className="text-[19px] font-bold tracking-tight">완료한 태스크</h1>
        <span className="text-[13.5px] font-medium text-zinc-400">{completed.length}건</span>
      </div>
      <p className="mb-3 text-[13px] text-zinc-500">체크 표시를 누르면 완료가 취소됩니다.</p>
      <input
        value={search}
        onChange={e => setSearch(e.target.value)}
        placeholder="완료한 태스크 검색"
        aria-label="완료한 태스크 검색"
        className="mb-4 w-full rounded-md border border-zinc-300 bg-transparent px-3 py-2 text-[14px] outline-none focus:border-blue-500 dark:border-zinc-700"
      />
      {loading && <p className="mb-3 text-[13px] text-zinc-400">이전 완료 기록을 불러오는 중…</p>}
      {error && <p role="alert" className="mb-3 text-[13px] text-red-600">이전 완료 기록을 불러오지 못했습니다. <button className="underline" onClick={() => setRetry(n => n + 1)}>다시 시도</button></p>}
      {completed.map(t => (
        <TaskRow key={t.id} task={t} onOpen={openDetail} trailing={
          <span className="whitespace-nowrap text-[12px] text-zinc-400">{t.completed_at ? `완료 ${new Date(t.completed_at).toLocaleDateString('ko-KR')}` : '완료일 없음'}</span>
        } />
      ))}
      {!loading && !error && completed.length === 0 && <div className="rounded-lg border border-dashed border-zinc-300 p-10 text-center text-[14px] text-zinc-400 dark:border-zinc-700">{search ? '검색 결과가 없습니다' : '완료한 태스크가 없습니다'}</div>}
    </div>
  )
}
