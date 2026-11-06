import { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import api from "../api/axios";

function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState([]);
  const [count, setCount] = useState(0);
  const location = useLocation();

  // get the notifications and the unread count
  async function loadData() {
    try {
      const listRes = await api.get("/notifications/");
      const countRes = await api.get("/notifications/unread_count/");
      setList(listRes.data);
      setCount(countRes.data.count);
    } catch (err) {
      // if it fails, we simply keep the old list
    }
  }

  // load again whenever the user goes to another page
  useEffect(() => {
    loadData();
  }, [location.pathname]);

  // also check again every 30 seconds
  useEffect(() => {
    const timer = setInterval(loadData, 30000);
    return () => clearInterval(timer);
  }, []);

  async function handleRead(id) {
    await api.post("/notifications/" + id + "/mark_read/");
    loadData();
  }

  async function handleReadAll() {
    await api.post("/notifications/mark_all_read/");
    loadData();
  }

  async function handleDelete(e, id) {
    // stop the click from also marking it as read
    e.stopPropagation();
    await api.delete("/notifications/" + id + "/");
    loadData();
  }

  function getIcon(kind) {
    if (kind === "budget") {
      return "⚠️";
    }
    if (kind === "goal") {
      return "🎯";
    }
    return "🔔";
  }

  return (
    <div className="bell-box">
      <button className="bell" onClick={() => setOpen(!open)}>
        🔔
        {count > 0 && <span className="badge">{count}</span>}
      </button>

      {open && (
        <div className="dropdown">
          <div className="dd-head">
            <b>Notifications</b>
            {count > 0 && (
              <button className="link-btn" onClick={handleReadAll}>Mark all as read</button>
            )}
          </div>

          {list.length === 0 && <p className="empty">No notifications yet.</p>}

          {list.map((n) => (
            <div
              key={n.id}
              className={n.is_read ? "note" : "note unread"}
              onClick={() => handleRead(n.id)}
            >
              <span>{getIcon(n.kind)}</span>
              <div className="note-text">
                <p>{n.message}</p>
                <small>{new Date(n.created_at).toLocaleString()}</small>
              </div>
              <button className="del" onClick={(e) => handleDelete(e, n.id)}>×</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default NotificationBell;