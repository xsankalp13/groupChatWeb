"use client";

import { useState } from "react";
import { socket } from "@/lib/socket";
import { ChatInterface } from "@/components/chat-interface";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Label } from "@/components/ui/label";
import { MessageSquare, Zap, Loader2, Upload, User } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

export default function Home() {
  const [isInRoom, setIsInRoom] = useState(false);
  const [roomId, setRoomId] = useState("");
  const [userName, setUserName] = useState("");
  const [joinRoomId, setJoinRoomId] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [initialMessages, setInitialMessages] = useState<any[]>([]);
  const [selectedColor, setSelectedColor] = useState("#3b82f6"); // Default blue
  const [avatarUrl, setAvatarUrl] = useState("");

  const colors = [
    "#3b82f6", // Blue
    "#ef4444", // Red
    "#10b981", // Green
    "#f59e0b", // Yellow
    "#8b5cf6", // Purple
    "#ec4899", // Pink
    "#6366f1", // Indigo
    "#14b8a6", // Teal
  ];

  const compressImage = async (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = new Image();
        img.src = event.target?.result as string;
        img.onload = () => {
          const canvas = document.createElement("canvas");
          const MAX_WIDTH = 200; // Small size for avatar
          const MAX_HEIGHT = 200;
          let width = img.width;
          let height = img.height;

          if (width > height) {
            if (width > MAX_WIDTH) {
              height *= MAX_WIDTH / width;
              width = MAX_WIDTH;
            }
          } else {
            if (height > MAX_HEIGHT) {
              width *= MAX_HEIGHT / height;
              height = MAX_HEIGHT;
            }
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx?.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL("image/jpeg", 0.7));
        };
        img.onerror = (error) => reject(error);
      };
      reader.onerror = (error) => reject(error);
    });
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const compressed = await compressImage(file);
        setAvatarUrl(compressed);
      } catch (error) {
        console.error("Avatar compression failed", error);
      }
    }
  };

  const handleCreateRoom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!userName.trim()) {
      setError("Please enter a username");
      return;
    }

    setIsLoading(true);
    setError("");

    // Connect first if not connected
    if (!socket.connected) socket.connect();

    // Use a timeout to retry if connection takes time, or ensure connection
    // For this demo, we assume relatively fast connection
    socket.emit("create-room", userName, { color: selectedColor, avatarUrl }, (newRoomId: string) => {
      setRoomId(newRoomId);
      // Create room usually has 1 system message
      setInitialMessages([{ id: "system", sender: "System", text: `Room ${newRoomId} created`, system: true }]);
      setIsInRoom(true);
      setIsLoading(false);
    });
  };

  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!userName.trim() || !joinRoomId.trim()) {
      setError("Please enter username and room code");
      return;
    }

    setIsLoading(true);
    setError("");

    if (!socket.connected) socket.connect();

    socket.emit("join-room", { roomId: joinRoomId, name: userName, color: selectedColor, avatarUrl }, (response: any) => {
      if (response.error) {
        setError(response.error);
        setIsLoading(false);
      } else {
        setRoomId(joinRoomId);
        setInitialMessages(response.messages || []);
        setIsInRoom(true);
        setIsLoading(false);
      }
    });
  };

  const handleLeaveRoom = () => {
    socket.disconnect();
    setIsInRoom(false);
    setRoomId("");
    setInitialMessages([]);
    setError("");
  };

  if (isInRoom) {
    return (
      <ChatInterface
        roomId={roomId}
        userName={userName}
        color={selectedColor}
        avatarUrl={avatarUrl}
        initialMessages={initialMessages}
        onLeave={handleLeaveRoom}
      />
    );
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-screen p-4 bg-gradient-to-br from-indigo-50 via-white to-purple-50 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950">
      <div className="w-full max-w-md space-y-8">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center p-3 rounded-2xl bg-primary/10 mb-4">
            <MessageSquare className="w-8 h-8 text-primary" />
          </div>
          <h1 className="text-4xl font-bold tracking-tight bg-gradient-to-r from-primary to-purple-600 bg-clip-text text-transparent">Group Chat</h1>
          <p className="text-muted-foreground">Host a room or join one with a code.</p>
        </div>

        <Card className="border-muted/60 shadow-xl backdrop-blur-sm bg-background/80">
          <Tabs defaultValue="create" className="w-full">
            <div className="p-6 pb-0">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="create">Host Room</TabsTrigger>
                <TabsTrigger value="join">Join Room</TabsTrigger>
              </TabsList>
            </div>

            <CardContent className="p-6 pt-6">
              <TabsContent value="create" className="mt-0 space-y-4">
                <form onSubmit={handleCreateRoom} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="create-username">Username</Label>
                    <Input
                      id="create-username"
                      placeholder="Enter your name"
                      value={userName}
                      onChange={(e) => setUserName(e.target.value)}
                      className="h-11"
                    />
                  </div>

                  <div className="space-y-3">
                    <Label>Profile Customization</Label>
                    <div className="flex items-center gap-4">
                      <div className="relative group cursor-pointer">
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          id="avatar-upload-create"
                          onChange={handleAvatarUpload}
                        />
                        <Label htmlFor="avatar-upload-create" className="cursor-pointer">
                          <Avatar className="w-16 h-16 border-2 border-dashed border-muted-foreground/30 hover:border-primary transition-colors">
                            <AvatarImage src={avatarUrl} className="object-cover" />
                            <AvatarFallback className="bg-muted">
                              <Upload className="w-6 h-6 text-muted-foreground" />
                            </AvatarFallback>
                          </Avatar>
                          <div className="absolute inset-0 flex items-center justify-center bg-black/40 text-white opacity-0 group-hover:opacity-100 rounded-full transition-opacity text-xs font-medium">
                            Edit
                          </div>
                        </Label>
                      </div>

                      <div className="flex-1 space-y-2">
                        <Label className="text-xs text-muted-foreground">Pick a Color</Label>
                        <div className="flex gap-2 flex-wrap">
                          {colors.map((c) => (
                            <button
                              key={c}
                              type="button"
                              className={`w-6 h-6 rounded-full transition-transform ${selectedColor === c ? "scale-125 ring-2 ring-offset-2 ring-primary" : "hover:scale-110"}`}
                              style={{ backgroundColor: c }}
                              onClick={() => setSelectedColor(c)}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                  {error && <p className="text-sm text-destructive font-medium">{error}</p>}
                  <Button type="submit" className="w-full h-11 text-base" disabled={isLoading}>
                    {isLoading ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Creating...</> : <><Zap className="w-4 h-4 mr-2" /> Create Room</>}
                  </Button>
                </form>
              </TabsContent>

              <TabsContent value="join" className="mt-0 space-y-4">
                <form onSubmit={handleJoinRoom} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="join-username">Username</Label>
                    <Input
                      id="join-username"
                      placeholder="Enter your name"
                      value={userName}
                      onChange={(e) => setUserName(e.target.value)}
                      className="h-11"
                    />
                  </div>

                  <div className="space-y-3">
                    <Label>Profile Customization</Label>
                    <div className="flex items-center gap-4">
                      <div className="relative group cursor-pointer">
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          id="avatar-upload-join"
                          onChange={handleAvatarUpload}
                        />
                        <Label htmlFor="avatar-upload-join" className="cursor-pointer">
                          <Avatar className="w-16 h-16 border-2 border-dashed border-muted-foreground/30 hover:border-primary transition-colors">
                            <AvatarImage src={avatarUrl} className="object-cover" />
                            <AvatarFallback className="bg-muted">
                              <Upload className="w-6 h-6 text-muted-foreground" />
                            </AvatarFallback>
                          </Avatar>
                          <div className="absolute inset-0 flex items-center justify-center bg-black/40 text-white opacity-0 group-hover:opacity-100 rounded-full transition-opacity text-xs font-medium">
                            Edit
                          </div>
                        </Label>
                      </div>

                      <div className="flex-1 space-y-2">
                        <Label className="text-xs text-muted-foreground">Pick a Color</Label>
                        <div className="flex gap-2 flex-wrap">
                          {colors.map((c) => (
                            <button
                              key={c}
                              type="button"
                              className={`w-6 h-6 rounded-full transition-transform ${selectedColor === c ? "scale-125 ring-2 ring-offset-2 ring-primary" : "hover:scale-110"}`}
                              style={{ backgroundColor: c }}
                              onClick={() => setSelectedColor(c)}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="room-code">Room Code</Label>
                    <Input
                      id="room-code"
                      placeholder="e.g. A1B2C3"
                      value={joinRoomId}
                      onChange={(e) => setJoinRoomId(e.target.value.toUpperCase())}
                      className="h-11 font-mono uppercase tracking-widest placeholder:tracking-normal placeholder:font-sans"
                      maxLength={6}
                    />
                  </div>
                  {error && <p className="text-sm text-destructive font-medium">{error}</p>}
                  <Button type="submit" className="w-full h-11 text-base" disabled={isLoading}>
                    {isLoading ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Joining...</> : "Join Room"}
                  </Button>
                </form>
              </TabsContent>
            </CardContent>
          </Tabs>
        </Card>

        <p className="text-center text-xs text-muted-foreground/60">
          Messages are ephemeral and clear on refresh.
        </p>
      </div>
    </div>
  );
}
