import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ApiError, apiFetch, formatDateTime, formatRelativeTime } from '../../lib/api';
import type { CommentItem } from '../../lib/types';

interface CommentsSectionProps {
  postId: string;
  initialComments: CommentItem[];
}

function renderCommentBody(body: string): React.ReactNode {
  const match = /^(@[^\s]+)\s+([\s\S]*)$/.exec(body.trim());
  if (match) {
    return (
      <>
        <span className="reply-tag">{match[1]}</span>
        {match[2]}
      </>
    );
  }
  return body;
}

export function CommentsSection({ postId, initialComments }: CommentsSectionProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [comments, setComments] = useState<CommentItem[]>(initialComments);
  const [body, setBody] = useState('');
  const [replyTo, setReplyTo] = useState<{ id: string; authorName: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { topLevel, repliesByParent } = useMemo(() => {
    const top: CommentItem[] = [];
    const map: Record<string, CommentItem[]> = {};
    for (const c of comments) {
      if (c.parentId) {
        if (!map[c.parentId]) map[c.parentId] = [];
        map[c.parentId].push(c);
      } else {
        top.push(c);
      }
    }
    return { topLevel: top, repliesByParent: map };
  }, [comments]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = body.trim();
    if (!trimmed) {
      toast('Vui lòng nhập nội dung nhận xét.', { type: 'warn' });
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        body: replyTo && !trimmed.startsWith('@') ? `@${replyTo.authorName} ${trimmed}` : trimmed,
        parentId: replyTo ? replyTo.id : null,
      };
      const res = await apiFetch<{ comment: CommentItem }>(
        `/api/posts/${encodeURIComponent(postId)}/comments`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      setComments((prev) => [...prev, res.comment]);
      setBody('');
      setReplyTo(null);
      toast('Đã gửi nhận xét của bạn.', { type: 'success' });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Không thể gửi nhận xét.', { type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (commentId: string) => {
    try {
      await apiFetch(`/api/comments/${encodeURIComponent(commentId)}`, { method: 'DELETE' });
      setComments((prev) => prev.filter((c) => c.id !== commentId && c.parentId !== commentId));
      toast('Đã xóa nhận xét.', { type: 'info' });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Không thể xóa nhận xét.', { type: 'error' });
    }
  };

  const renderCommentNode = (c: CommentItem, rootId: string) => {
    const canDelete =
      user && (user.effectiveRole === 'ADMIN' || (c.userId && c.userId === user.id));

    return (
      <li className="comment" id={`c${c.id}`} key={c.id}>
        <div className="avatar-image-container">
          {c.authorAvatar && /^https?:\/\//i.test(c.authorAvatar) ? (
            <img src={c.authorAvatar} alt={c.authorName} loading="lazy" />
          ) : (
            <span>{(c.authorName || 'U').charAt(0).toUpperCase()}</span>
          )}
        </div>
        <div className="comment-block">
          <div className="comment-header">
            <cite className="user">{c.authorName}</cite>
            {c.isAdminAuthor && <span className="icon user blog-author" title="Quản trị viên DoHoa Pro" />}
            <span className="datetime secondary-text" title={formatDateTime(c.createdAt)}>
              {formatRelativeTime(c.createdAt)}
            </span>
          </div>
          <p className="comment-content">{renderCommentBody(c.body)}</p>
          <span className="comment-actions secondary-text">
            {user && (
              <button
                type="button"
                className="comment-reply"
                onClick={() => {
                  setReplyTo({ id: rootId, authorName: c.authorName });
                  const input = document.getElementById('comment-textarea');
                  input?.focus();
                }}
              >
                Trả lời
              </button>
            )}
            {canDelete && (
              <button type="button" onClick={() => handleDelete(c.id)}>
                Xóa
              </button>
            )}
          </span>
        </div>

        {repliesByParent[c.id] && repliesByParent[c.id].length > 0 && (
          <div className="comment-replies">
            <div className="comment-thread inline-thread">
              <ol>
                {repliesByParent[c.id].map((child) => renderCommentNode(child, c.id))}
              </ol>
            </div>
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="cmt-wrap" data-post-id={postId}>
      <section className="comments threaded" id="comments">
        <h3 className="title">Nhận xét ({comments.length})</h3>

        {topLevel.length > 0 && (
          <div className="comment-thread toplevel-thread">
            <ol>{topLevel.map((c) => renderCommentNode(c, c.id))}</ol>
          </div>
        )}

        <div className="comment-footer" style={{ marginTop: 18 }}>
          {user ? (
            <form className="dp-form" onSubmit={handleSubmit}>
              {replyTo && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '6px 12px',
                    borderRadius: 10,
                    background: 'var(--brand-soft)',
                    fontSize: 12,
                  }}
                >
                  <span>
                    Đang trả lời <strong>@{replyTo.authorName}</strong>
                  </span>
                  <button
                    type="button"
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--brand)',
                      cursor: 'pointer',
                      fontSize: 12,
                    }}
                    onClick={() => setReplyTo(null)}
                  >
                    Hủy
                  </button>
                </div>
              )}
              <textarea
                id="comment-textarea"
                className="dp-textarea"
                placeholder="Viết nhận xét của bạn về tài nguyên này..."
                value={body}
                onChange={(e) => setBody(e.target.value)}
                maxLength={2000}
              />
              <div>
                <button type="submit" className="dp-btn" disabled={submitting}>
                  {submitting ? 'Đang gửi...' : 'Gửi nhận xét'}
                </button>
              </div>
            </form>
          ) : (
            <div className="dp-alert" style={{ marginBottom: 0 }}>
              Vui lòng <Link to="/login" style={{ fontWeight: 600 }}>đăng nhập</Link> để bình luận hoặc trả lời nhận xét.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
