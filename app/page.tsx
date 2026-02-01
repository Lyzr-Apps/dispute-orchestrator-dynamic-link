'use client'

import { useState, useEffect, useRef } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Progress } from '@/components/ui/progress'
import {
  Send,
  Loader2,
  Shield,
  CreditCard,
  Clock,
  CheckCircle,
  AlertCircle,
  Copy,
  CheckCheck
} from 'lucide-react'
import { callAIAgent } from '@/lib/aiAgent'
import type { NormalizedAgentResponse } from '@/lib/aiAgent'

// Agent ID from the dispute orchestrator
const AGENT_ID = "697f2c63d36f070193f5ef09"

// TypeScript interfaces based on ACTUAL test response
interface Transaction {
  transaction_id: string
  merchant: string
  amount: number
  date: string
  status?: string
}

interface FraudScreeningProgress {
  current_scenario: string | null
  questions_asked: string[]
  questions_remaining: number
  validation_complete: boolean
}

interface DisputeDiagnosticReport {
  ticket_id?: string
  decision?: string
  details?: string
  [key: string]: any
}

interface DisputeResult {
  conversation_stage: string
  customer_identified: boolean
  transactions_found: Transaction[]
  grouped_disputes: any[]
  fraud_screening_progress: FraudScreeningProgress
  next_question: string | null
  fraud_decision: string | null
  dispute_diagnostic_report: DisputeDiagnosticReport | null
  message: string
}

interface ChatMessage {
  id: string
  role: 'user' | 'agent'
  content: string
  timestamp: Date
  result?: DisputeResult
}

// Transaction Card Component
function TransactionCard({ transaction, onDispute }: { transaction: Transaction; onDispute: (txId: string) => void }) {
  return (
    <Card className="mt-2 border-gray-200">
      <CardContent className="p-3">
        <div className="flex justify-between items-start">
          <div className="flex-1">
            <div className="font-medium text-gray-900">{transaction.merchant}</div>
            <div className="text-sm text-gray-500 mt-1">
              {transaction.date} • ID: {transaction.transaction_id}
            </div>
          </div>
          <div className="text-right ml-4">
            <div className="font-semibold text-gray-900">${transaction.amount.toFixed(2)}</div>
            {transaction.status && (
              <Badge variant="outline" className="mt-1 text-xs">
                {transaction.status}
              </Badge>
            )}
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="mt-2 w-full text-navy-600 border-navy-200 hover:bg-navy-50"
          onClick={() => onDispute(transaction.transaction_id)}
        >
          Dispute This Transaction
        </Button>
      </CardContent>
    </Card>
  )
}

// Fraud Screening Progress Component
function FraudProgress({ progress }: { progress: FraudScreeningProgress }) {
  const totalQuestions = progress.questions_asked.length + progress.questions_remaining
  const progressPercent = totalQuestions > 0 ? (progress.questions_asked.length / totalQuestions) * 100 : 0

  return (
    <Card className="mt-2 border-blue-200 bg-blue-50">
      <CardContent className="p-3">
        <div className="flex items-center gap-2 mb-2">
          <Shield className="h-4 w-4 text-blue-600" />
          <span className="text-sm font-medium text-blue-900">Fraud Screening Progress</span>
        </div>
        <Progress value={progressPercent} className="h-2 mb-2" />
        <div className="text-xs text-blue-700">
          {progress.questions_asked.length} of {totalQuestions} questions answered
          {progress.validation_complete && (
            <span className="ml-2 text-green-600 font-medium">✓ Complete</span>
          )}
        </div>
        {progress.current_scenario && (
          <div className="text-xs text-blue-600 mt-1">
            Scenario: {progress.current_scenario}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

// Dispute Report Component
function DisputeReport({ report }: { report: DisputeDiagnosticReport }) {
  const [copied, setCopied] = useState(false)

  const copyTicketId = () => {
    if (report.ticket_id) {
      navigator.clipboard.writeText(report.ticket_id).catch(() => {
        // Fallback for iframe restrictions
        const textarea = document.createElement('textarea')
        textarea.value = report.ticket_id!
        document.body.appendChild(textarea)
        textarea.select()
        document.execCommand('copy')
        document.body.removeChild(textarea)
      })
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  return (
    <Card className="mt-2 border-green-200 bg-green-50">
      <CardContent className="p-3">
        <div className="flex items-center gap-2 mb-2">
          <CheckCircle className="h-4 w-4 text-green-600" />
          <span className="text-sm font-medium text-green-900">Dispute Filed</span>
        </div>
        {report.ticket_id && (
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs text-green-700">Ticket ID:</span>
            <code className="text-xs bg-white px-2 py-1 rounded border border-green-200">
              {report.ticket_id}
            </code>
            <Button
              variant="ghost"
              size="sm"
              className="h-6 w-6 p-0"
              onClick={copyTicketId}
            >
              {copied ? (
                <CheckCheck className="h-3 w-3 text-green-600" />
              ) : (
                <Copy className="h-3 w-3 text-green-600" />
              )}
            </Button>
          </div>
        )}
        {report.decision && (
          <div className="text-xs text-green-700">
            Decision: <span className="font-medium">{report.decision}</span>
          </div>
        )}
        {report.details && (
          <div className="text-xs text-green-600 mt-1">{report.details}</div>
        )}
      </CardContent>
    </Card>
  )
}

// Message Bubble Component
function MessageBubble({ message, onDisputeTransaction }: {
  message: ChatMessage;
  onDisputeTransaction: (txId: string) => void
}) {
  const isAgent = message.role === 'agent'
  const result = message.result

  return (
    <div className={`flex ${isAgent ? 'justify-start' : 'justify-end'} mb-4`}>
      <div className={`max-w-[80%] ${isAgent ? 'items-start' : 'items-end'} flex flex-col`}>
        {/* Main Message Bubble */}
        <div
          className={`rounded-lg px-4 py-3 ${
            isAgent
              ? 'bg-gray-100 text-gray-900'
              : 'bg-[#1a365d] text-white'
          }`}
        >
          <div className="text-sm whitespace-pre-wrap">{message.content}</div>
        </div>

        {/* Agent-specific result components */}
        {isAgent && result && (
          <div className="w-full mt-2">
            {/* Conversation Stage Badge */}
            {result.conversation_stage && (
              <Badge variant="outline" className="mb-2 text-xs">
                Stage: {result.conversation_stage.replace(/_/g, ' ')}
              </Badge>
            )}

            {/* Transactions Found */}
            {result.transactions_found && result.transactions_found.length > 0 && (
              <div className="space-y-2">
                {result.transactions_found.map((tx, idx) => (
                  <TransactionCard
                    key={tx.transaction_id || idx}
                    transaction={tx}
                    onDispute={onDisputeTransaction}
                  />
                ))}
              </div>
            )}

            {/* Fraud Screening Progress */}
            {result.fraud_screening_progress &&
             result.fraud_screening_progress.questions_remaining > 0 && (
              <FraudProgress progress={result.fraud_screening_progress} />
            )}

            {/* Dispute Report */}
            {result.dispute_diagnostic_report && (
              <DisputeReport report={result.dispute_diagnostic_report} />
            )}

            {/* Fraud Decision Badge */}
            {result.fraud_decision && (
              <Badge
                variant={result.fraud_decision.toLowerCase().includes('approved') ? 'default' : 'outline'}
                className="mt-2"
              >
                {result.fraud_decision}
              </Badge>
            )}
          </div>
        )}

        {/* Timestamp */}
        <div className="text-xs text-gray-500 mt-1 px-1">
          {message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </div>
      </div>
    </div>
  )
}

// Quick Action Chips Component
function QuickActions({ onAction }: { onAction: (message: string) => void }) {
  const actions = [
    { label: 'Block My Card', icon: CreditCard, message: 'I need to block my card immediately' },
    { label: 'Review Transactions', icon: Clock, message: 'I want to review recent transactions' },
    { label: 'Report Fraud', icon: AlertCircle, message: 'I need to report fraudulent activity' }
  ]

  return (
    <div className="flex gap-2 flex-wrap mb-3">
      {actions.map((action, idx) => {
        const Icon = action.icon
        return (
          <Button
            key={idx}
            variant="outline"
            size="sm"
            onClick={() => onAction(action.message)}
            className="text-xs h-8"
          >
            <Icon className="h-3 w-3 mr-1" />
            {action.label}
          </Button>
        )
      })}
    </div>
  )
}

// Main Chat Page
export default function Home() {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [inputValue, setInputValue] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [sessionId] = useState(() => `session-${Date.now()}`)
  const [userId] = useState(() => `user-${Date.now()}`)
  const [showQuickActions, setShowQuickActions] = useState(true)
  const scrollAreaRef = useRef<HTMLDivElement>(null)

  // Auto-scroll to bottom
  useEffect(() => {
    if (scrollAreaRef.current) {
      const scrollContainer = scrollAreaRef.current.querySelector('[data-radix-scroll-area-viewport]')
      if (scrollContainer) {
        scrollContainer.scrollTop = scrollContainer.scrollHeight
      }
    }
  }, [messages])

  const handleSendMessage = async (messageText?: string) => {
    const textToSend = messageText || inputValue.trim()
    if (!textToSend || isLoading) return

    // Hide quick actions after first message
    if (showQuickActions) setShowQuickActions(false)

    // Add user message
    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: textToSend,
      timestamp: new Date()
    }
    setMessages(prev => [...prev, userMessage])
    setInputValue('')
    setIsLoading(true)

    // Call agent
    const result = await callAIAgent(textToSend, AGENT_ID, {
      user_id: userId,
      session_id: sessionId
    })

    setIsLoading(false)

    if (result.success && result.response.status === 'success') {
      const agentResult = result.response.result as DisputeResult
      const agentMessage: ChatMessage = {
        id: `agent-${Date.now()}`,
        role: 'agent',
        content: agentResult.message || 'I apologize, but I encountered an issue processing your request.',
        timestamp: new Date(),
        result: agentResult
      }
      setMessages(prev => [...prev, agentMessage])
    } else {
      // Error handling
      const errorMessage: ChatMessage = {
        id: `agent-error-${Date.now()}`,
        role: 'agent',
        content: result.error || 'I apologize for the inconvenience. Please try again.',
        timestamp: new Date()
      }
      setMessages(prev => [...prev, errorMessage])
    }
  }

  const handleDisputeTransaction = (txId: string) => {
    handleSendMessage(`I want to dispute transaction ${txId}`)
  }

  const handleQuickAction = (message: string) => {
    handleSendMessage(message)
  }

  // Send initial greeting when page loads
  useEffect(() => {
    handleSendMessage('Hello')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="h-screen flex flex-col bg-white">
      {/* Header */}
      <div className="bg-[#1a365d] text-white px-6 py-4 shadow-md">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Shield className="h-8 w-8" />
            <div>
              <h1 className="text-xl font-semibold">Card Dispute Services</h1>
              <p className="text-sm text-blue-200">Secure Banking Portal</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="bg-green-500 text-white border-green-400">
              <div className="h-2 w-2 bg-white rounded-full mr-2 animate-pulse" />
              Active Session
            </Badge>
          </div>
        </div>
      </div>

      {/* Chat Area */}
      <ScrollArea className="flex-1 px-4 py-6" ref={scrollAreaRef}>
        <div className="max-w-4xl mx-auto">
          {messages.map((message) => (
            <MessageBubble
              key={message.id}
              message={message}
              onDisputeTransaction={handleDisputeTransaction}
            />
          ))}

          {/* Typing Indicator */}
          {isLoading && (
            <div className="flex justify-start mb-4">
              <div className="bg-gray-100 rounded-lg px-4 py-3">
                <div className="flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-gray-600" />
                  <span className="text-sm text-gray-600">Agent is typing...</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </ScrollArea>

      {/* Input Area */}
      <div className="border-t border-gray-200 bg-white px-4 py-4">
        <div className="max-w-4xl mx-auto">
          {/* Quick Actions */}
          {showQuickActions && messages.length === 0 && !isLoading && (
            <QuickActions onAction={handleQuickAction} />
          )}

          {/* Input Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              handleSendMessage()
            }}
            className="flex gap-2"
          >
            <Input
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Type your message..."
              disabled={isLoading}
              className="flex-1"
            />
            <Button
              type="submit"
              disabled={isLoading || !inputValue.trim()}
              className="bg-[#1a365d] hover:bg-[#2d4a7c]"
            >
              {isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </Button>
          </form>

          {/* Status Footer */}
          <div className="flex items-center justify-center gap-2 mt-3 text-xs text-gray-500">
            <Shield className="h-3 w-3" />
            <span>End-to-end encrypted • Professional Banking Support</span>
          </div>
        </div>
      </div>
    </div>
  )
}
