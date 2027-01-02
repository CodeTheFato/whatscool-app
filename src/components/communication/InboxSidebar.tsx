"use client"

import { useState, useMemo } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Badge } from "@/components/ui/badge"
import { Plus, Search } from "lucide-react"
import InboxListItem from "./InboxListItem"
import type { UnifiedItem, InboxFilter, InboxView } from "./types"

interface InboxSidebarProps {
  items: UnifiedItem[]
  currentView: InboxView
  onSelectItem: (view: InboxView) => void
  canCreate: boolean
  unreadCount: number
}

const FILTER_TABS: { id: InboxFilter; label: string }[] = [
  { id: "all", label: "Todos" },
  { id: "comunicados", label: "Comunicados" },
  { id: "conversas", label: "Conversas" },
]

export default function InboxSidebar({
  items,
  currentView,
  onSelectItem,
  canCreate,
  unreadCount,
}: InboxSidebarProps) {
  const [filter, setFilter] = useState<InboxFilter>("all")
  const [search, setSearch] = useState("")

  const filteredItems = useMemo(() => {
    let result = items

    if (filter === "comunicados") {
      result = result.filter((i) => i.kind === "announcement")
    } else if (filter === "conversas") {
      result = result.filter((i) => i.kind === "conversation")
    }

    if (search.trim()) {
      const q = search.toLowerCase().trim()
      result = result.filter((item) => {
        if (item.kind === "announcement") {
          return (
            (item.data.title && item.data.title.toLowerCase().includes(q)) ||
            item.data.content.toLowerCase().includes(q)
          )
        }
        return (
          item.data.displayName.toLowerCase().includes(q) ||
          item.data.subject.toLowerCase().includes(q) ||
          (item.data.lastMessagePreview && item.data.lastMessagePreview.toLowerCase().includes(q))
        )
      })
    }

    return result
  }, [items, filter, search])

  const isItemSelected = (item: UnifiedItem) => {
    if (currentView.type === "announcement" && item.kind === "announcement") {
      return currentView.id === item.data.id
    }
    if (currentView.type === "conversation" && item.kind === "conversation") {
      return currentView.id === item.data.id
    }
    return false
  }

  return (
    <>
      {/* Header */}
      <div className="p-4 border-b flex-shrink-0">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-bold text-gray-900">Comunicação</h2>
          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <Badge className="bg-brand-600 text-white text-[10px] px-1.5 py-0">
                {unreadCount}
              </Badge>
            )}
            {canCreate && (
              <Button
                size="icon"
                variant="ghost"
                className="h-8 w-8 hover:bg-gray-100"
                onClick={() => onSelectItem({ type: "new", intent: "comunicado" })}
              >
                <Plus className="h-5 w-5" />
              </Button>
            )}
          </div>
        </div>

        {/* Search */}
        <div className="relative mb-3">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Pesquisar..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-9 bg-gray-100 border-0 focus-visible:ring-1"
          />
        </div>

        {/* Filter tabs */}
        <div className="flex gap-1">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-full transition-colors ${
                filter === tab.id
                  ? "bg-brand-600 text-white"
                  : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* List */}
      <ScrollArea className="flex-1">
        {filteredItems.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-sm text-muted-foreground">
              {search ? "Nenhum resultado encontrado" : "Nenhuma comunicação ainda"}
            </p>
          </div>
        ) : (
          filteredItems.map((item) => (
            <InboxListItem
              key={`${item.kind}-${item.data.id}`}
              item={item}
              isSelected={isItemSelected(item)}
              onClick={() =>
                onSelectItem(
                  item.kind === "announcement"
                    ? { type: "announcement", id: item.data.id }
                    : { type: "conversation", id: item.data.id }
                )
              }
            />
          ))
        )}
      </ScrollArea>
    </>
  )
}
