import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase";
import "./App.css";

const emptyForm = {
  title: "",
  description: "",
  date_text: "",
  sort_order: 0,
};

export default function Admin() {
  const [session, setSession] = useState(null);
  const [cards, setCards] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [file, setFile] = useState(null);
  const [editingId, setEditingId] = useState(null);

  const [profileFile, setProfileFile] = useState(null);
  const [songFile, setSongFile] = useState(null);
  const [settings, setSettings] = useState(null);

  const [loginData, setLoginData] = useState({
    email: "",
    password: "",
  });

  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const fetchCards = async () => {
    const { data, error } = await supabase
      .from("memory_cards")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("id", { ascending: true });

    if (!error && data) {
      setCards(data);
    }
  };

  const fetchSettings = async () => {
    const { data, error } = await supabase
      .from("site_settings")
      .select("*")
      .limit(1)
      .maybeSingle();

    if (!error) {
      setSettings(data || null);
    }
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session ?? null);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });

    fetchCards();
    fetchSettings();

    return () => subscription.unsubscribe();
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    setMessage("");
    setLoading(true);

    const { error } = await supabase.auth.signInWithPassword({
      email: loginData.email,
      password: loginData.password,
    });

    if (error) {
      setMessage(error.message);
    } else {
      setMessage("تم تسجيل الدخول");
    }

    setLoading(false);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
  };

  const uploadToBucket = async (bucketName, selectedFile, folder = "") => {
    if (!selectedFile) return null;

    const fileExt = selectedFile.name.split(".").pop();
    const fileName = `${folder}${Date.now()}-${Math.random()
      .toString(36)
      .slice(2)}.${fileExt}`;

    const { error: uploadError } = await supabase.storage
      .from(bucketName)
      .upload(fileName, selectedFile, { upsert: true });

    if (uploadError) {
      throw new Error(uploadError.message);
    }

    const { data } = supabase.storage.from(bucketName).getPublicUrl(fileName);
    return data.publicUrl;
  };

  const resetForm = () => {
    setForm(emptyForm);
    setFile(null);
    setEditingId(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage("");
    setLoading(true);

    try {
      let imageUrl = null;

      if (file) {
        imageUrl = await uploadToBucket("site-images", file, "cards/");
      }

      if (editingId) {
        const oldCard = cards.find((item) => item.id === editingId);

        const payload = {
          title: form.title,
          description: form.description,
          date_text: form.date_text,
          sort_order: Number(form.sort_order) || 0,
          image_url: imageUrl || oldCard?.image_url || "",
        };

        const { error } = await supabase
          .from("memory_cards")
          .update(payload)
          .eq("id", editingId);

        if (error) throw new Error(error.message);

        setMessage("تم تعديل الكارت بنجاح");
      } else {
        if (!imageUrl) {
          throw new Error("اختار صورة الأول");
        }

        const { error } = await supabase.from("memory_cards").insert([
          {
            title: form.title,
            description: form.description,
            date_text: form.date_text,
            sort_order: Number(form.sort_order) || 0,
            image_url: imageUrl,
          },
        ]);

        if (error) throw new Error(error.message);

        setMessage("تم إضافة الكارت بنجاح");
      }

      resetForm();
      await fetchCards();
    } catch (err) {
      setMessage(err.message || "حصل خطأ");
    }

    setLoading(false);
  };

  const handleSiteAssetsSubmit = async (e) => {
    e.preventDefault();
    setMessage("");
    setLoading(true);

    try {
      let profileImageUrl = settings?.profile_image_url || null;
      let songUrl = settings?.song_url || null;

      if (profileFile) {
        profileImageUrl = await uploadToBucket(
          "site-assets",
          profileFile,
          "profile/"
        );
      }

      if (songFile) {
        songUrl = await uploadToBucket("site-assets", songFile, "songs/");
      }

      if (settings?.id) {
        const { error } = await supabase
          .from("site_settings")
          .update({
            profile_image_url: profileImageUrl,
            song_url: songUrl,
          })
          .eq("id", settings.id);

        if (error) throw new Error(error.message);
      } else {
        const { error } = await supabase.from("site_settings").insert([
          {
            profile_image_url: profileImageUrl,
            song_url: songUrl,
          },
        ]);

        if (error) throw new Error(error.message);
      }

      setProfileFile(null);
      setSongFile(null);
      await fetchSettings();
      setMessage("تم حفظ صورة البروفايل والأغنية");
    } catch (err) {
      setMessage(err.message || "حصل خطأ أثناء حفظ الإعدادات");
    }

    setLoading(false);
  };

  const handleEdit = (card) => {
    setEditingId(card.id);
    setForm({
      title: card.title || "",
      description: card.description || "",
      date_text: card.date_text || "",
      sort_order: card.sort_order || 0,
    });
    setFile(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDelete = async (id) => {
    const confirmDelete = window.confirm("متأكد إنك عايز تمسح الكارت ده؟");
    if (!confirmDelete) return;

    const { error } = await supabase.from("memory_cards").delete().eq("id", id);

    if (error) {
      setMessage(error.message);
      return;
    }

    setMessage("تم حذف الكارت");
    fetchCards();
  };

  if (!session) {
    return (
      <div className="admin-page" dir="rtl">
        <div className="container">
          <div className="admin-card glass">
            <h1>تسجيل دخول لوحة التحكم</h1>
            <p className="admin-sub">
              ادخل بالإيميل والباسورد اللي عملتهم في Supabase Auth
            </p>

            <form className="admin-form" onSubmit={handleLogin}>
              <input
                type="email"
                placeholder="الإيميل"
                value={loginData.email}
                onChange={(e) =>
                  setLoginData((prev) => ({ ...prev, email: e.target.value }))
                }
              />
              <input
                type="password"
                placeholder="الباسورد"
                value={loginData.password}
                onChange={(e) =>
                  setLoginData((prev) => ({
                    ...prev,
                    password: e.target.value,
                  }))
                }
              />
              <button type="submit" className="btn btn-primary">
                {loading ? "جاري الدخول..." : "دخول"}
              </button>
            </form>

            {message && <div className="admin-message">{message}</div>}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-page" dir="rtl">
      <div className="container">
        <div className="admin-topbar glass">
          <h1>لوحة التحكم</h1>
          <button className="btn btn-secondary" onClick={handleLogout}>
            تسجيل خروج
          </button>
        </div>

        <div className="admin-grid" style={{ marginBottom: "24px" }}>
          <div className="admin-card glass">
            <h2>إعدادات الموقع</h2>

            <form className="admin-form" onSubmit={handleSiteAssetsSubmit}>
              <label>صورة البروفايل</label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setProfileFile(e.target.files?.[0] || null)}
              />

              {settings?.profile_image_url && (
                <img
                  src={settings.profile_image_url}
                  alt="profile preview"
                  style={{
                    width: "120px",
                    height: "120px",
                    objectFit: "cover",
                    borderRadius: "20px",
                  }}
                />
              )}

              <label>الأغنية</label>
              <input
                type="file"
                accept="audio/*"
                onChange={(e) => setSongFile(e.target.files?.[0] || null)}
              />

              {settings?.song_url && (
                <audio controls src={settings.song_url} />
              )}

              <button type="submit" className="btn btn-primary">
                {loading ? "جاري الحفظ..." : "حفظ الإعدادات"}
              </button>
            </form>
          </div>

          <div className="admin-card glass">
            <h2>الكروت الموجودة</h2>

            <div className="admin-list">
              {cards.map((card) => (
                <div className="admin-item" key={card.id}>
                  <img src={card.image_url} alt={card.title} />
                  <div className="admin-item-content">
                    <h3>{card.title}</h3>
                    <small>{card.date_text}</small>
                    <p>{card.description}</p>
                    <div className="admin-item-actions">
                      <button
                        className="btn btn-secondary"
                        onClick={() => handleEdit(card)}
                      >
                        تعديل
                      </button>
                      <button
                        className="btn btn-primary"
                        onClick={() => handleDelete(card.id)}
                      >
                        حذف
                      </button>
                    </div>
                  </div>
                </div>
              ))}

              {cards.length === 0 && (
                <p className="admin-empty">مفيش كروت مضافة لسه</p>
              )}
            </div>
          </div>
        </div>

        <div className="admin-grid">
          <div className="admin-card glass">
            <h2>{editingId ? "تعديل كارت" : "إضافة كارت جديد"}</h2>

            <form className="admin-form" onSubmit={handleSubmit}>
              <input
                type="text"
                placeholder="العنوان"
                value={form.title}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, title: e.target.value }))
                }
                required
              />

              <textarea
                placeholder="النص أو الوصف"
                value={form.description}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    description: e.target.value,
                  }))
                }
                rows={5}
                required
              />

              <input
                type="text"
                placeholder="التاريخ أو ملاحظة قصيرة"
                value={form.date_text}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, date_text: e.target.value }))
                }
              />

              <input
                type="number"
                placeholder="الترتيب"
                value={form.sort_order}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    sort_order: e.target.value,
                  }))
                }
              />

              <input
                type="file"
                accept="image/*"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                required={!editingId}
              />

              <div className="admin-actions">
                <button type="submit" className="btn btn-primary">
                  {loading
                    ? "جاري الحفظ..."
                    : editingId
                    ? "حفظ التعديل"
                    : "إضافة"}
                </button>

                {editingId && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={resetForm}
                  >
                    إلغاء التعديل
                  </button>
                )}
              </div>
            </form>

            {message && <div className="admin-message">{message}</div>}
          </div>

          <div className="admin-card glass">
            <h2>ملاحظة</h2>
            <p className="admin-sub">
              من هنا تقدر تضيف الصور والنصوص، وكمان تغيّر صورة البروفايل
              والأغنية من غير ما تعدل الكود.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}