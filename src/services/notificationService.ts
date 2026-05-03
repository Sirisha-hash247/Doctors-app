import { db } from "../firebase";
import { collection, addDoc, serverTimestamp, query, where, onSnapshot, orderBy, updateDoc, doc, deleteDoc, getDocs, limit } from "firebase/firestore";

export type NotificationType = "appointment" | "ehr" | "message";

export interface Notification {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: NotificationType;
  read: boolean;
  createdAt: any;
}

export const NotificationService = {
  async getUserNameByEmail(email: string): Promise<string> {
    try {
      const q = query(collection(db, "users"), where("email", "==", email), limit(1));
      const snap = await getDocs(q);
      if (!snap.empty) {
        return snap.docs[0].data().displayName || email;
      }
      return email;
    } catch (error) {
      console.error("Error fetching user name:", error);
      return email;
    }
  },

  async createNotification(userId: string, title: string, message: string, type: NotificationType) {
    try {
      await addDoc(collection(db, "notifications"), {
        userId,
        title,
        message,
        type,
        read: false,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      console.error("Error creating notification:", error);
    }
  },

  subscribeToNotifications(userId: string, callback: (notifications: Notification[]) => void, onError?: (error: any) => void) {
    const q = query(
      collection(db, "notifications"),
      where("userId", "==", userId),
      orderBy("createdAt", "desc")
    );

    return onSnapshot(q, (snapshot) => {
      const notifications = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as Notification));
      callback(notifications);
    }, onError);
  },

  async markAsRead(notificationId: string) {
    try {
      await updateDoc(doc(db, "notifications", notificationId), {
        read: true
      });
    } catch (error) {
      console.error("Error marking notification as read:", error);
    }
  },

  async deleteNotification(notificationId: string) {
    try {
      await deleteDoc(doc(db, "notifications", notificationId));
    } catch (error) {
      console.error("Error deleting notification:", error);
    }
  }
};
