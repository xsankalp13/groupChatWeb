"use client";

import { useEffect, useRef, useState } from "react";
import { socket } from "@/lib/socket";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from "@/components/ui/card";
import { Send, Users, LogOut, Loader2, Paperclip } from "lucide-react";

type Message = {
    id: string;
    sender: string;
    text: string;
    system?: boolean;
    color?: string;
    avatarUrl?: string;
};

interface ChatInterfaceProps {
    roomId: string;
    userName: string;
    color?: string;
    avatarUrl?: string;
    initialMessages?: Message[];
    onLeave: () => void;
}

export function ChatInterface({ roomId, userName, color, avatarUrl, initialMessages = [], onLeave }: ChatInterfaceProps) {
    const [messages, setMessages] = useState<Message[]>(initialMessages);
    const [inputMessage, setInputMessage] = useState("");
    const fileInputRef = useRef<HTMLInputElement>(null);
    const scrollRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const onConnect = () => {
            // Re-join the room upon connection to ensure we are in the socket channel
            socket.emit("join-room", { roomId, name: userName, color, avatarUrl }, (response: any) => {
                if (response.messages) {
                    // Optionally sync missing messages? For now just ensuring subscription
                }
            });
        };

        socket.on("connect", onConnect);

        // If already connected (which is likely since we connected in landing page), ensure we are joined
        if (socket.connected) {
            onConnect();
        } else {
            socket.connect();
        }

        socket.on("receive-message", (msg: Message) => {
            setMessages((prev) => {
                // De-duplicate in case of race conditions
                if (prev.some(m => m.id === msg.id)) return prev;
                return [...prev, msg];
            });
        });

        socket.on("user-joined", (name: string) => {
            setMessages((prev) => [
                ...prev,
                { id: Math.random().toString(), sender: "System", text: `${name} joined the room`, system: true },
            ]);
        });

        socket.on("user-left", (name: string) => {
            setMessages((prev) => [
                ...prev,
                { id: Math.random().toString(), sender: "System", text: `${name} left the room`, system: true },
            ]);
        });

        return () => {
            socket.off("connect", onConnect);
            socket.off("receive-message");
            socket.off("user-joined");
            socket.off("user-left");
            // Do NOT disconnect here if we want to persist across component remounts in strict mode? 
            // Actually usually we should disconnect on unmount, but strict mode mounts/unmounts rapidly.
            // Better to keep connection open or handle strict mode gracefully.
            // For this simple app, let's disconnect to clean up loop.
            socket.disconnect();
        };
    }, []); // Removed deps to run only on mount

    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollIntoView({ behavior: "smooth" });
        }
    }, [messages]);

    const sendMessage = (e: React.FormEvent) => {
        e.preventDefault();
        if (inputMessage.trim()) {
            socket.emit("send-message", { roomId, message: inputMessage });
            setInputMessage("");
        }
    };

    const compressImage = async (file: File): Promise<string> => {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.readAsDataURL(file);
            reader.onload = (event) => {
                const img = new Image();
                img.src = event.target?.result as string;
                img.onload = () => {
                    const canvas = document.createElement("canvas");
                    const MAX_WIDTH = 800;
                    const MAX_HEIGHT = 800;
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
                    resolve(canvas.toDataURL("image/jpeg", 0.7)); // Compress to JPEG with 70% quality
                };
                img.onerror = (error) => reject(error);
            };
            reader.onerror = (error) => reject(error);
        });
    };

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            try {
                const compressedImage = await compressImage(file);
                socket.emit("send-message", { roomId, message: compressedImage });
            } catch (error) {
                console.error("Image compression failed", error);
                alert("Failed to process image.");
            }
        }
    };

    const triggerFileUpload = () => {
        fileInputRef.current?.click();
    };

    return (
        <div className="flex flex-col h-screen max-w-2xl mx-auto p-4">
            <Card className="flex-1 flex flex-col shadow-xl border-t-4 border-t-primary">
                <CardHeader className="flex flex-row items-center justify-between border-b p-4">
                    <div className="flex items-center gap-2">
                        <Users className="w-5 h-5 text-primary" />
                        <CardTitle>Room: <span className="font-mono text-primary">{roomId}</span></CardTitle>
                    </div>
                    <Button variant="ghost" size="sm" onClick={onLeave} className="text-muted-foreground hover:text-destructive">
                        <LogOut className="w-4 h-4 mr-2" />
                        Leave
                    </Button>
                </CardHeader>
                <CardContent className="flex-1 p-0 overflow-hidden relative bg-muted/20">
                    <ScrollArea className="h-[calc(100vh-250px)] p-4">
                        <div className="flex flex-col gap-4">
                            {messages.map((msg) => (
                                <div
                                    key={msg.id}
                                    className={`flex ${msg.system ? "justify-center" : msg.sender === userName ? "justify-end" : "justify-start"}`}
                                >
                                    {msg.system ? (
                                        <span className="text-xs text-muted-foreground bg-muted px-2 py-1 rounded-full">{msg.text}</span>
                                    ) : (
                                        <div className={`flex items-end gap-2 max-w-[80%] ${msg.sender === userName ? "flex-row-reverse" : ""}`}>
                                            <Avatar className="w-8 h-8 border-2 border-background shrink-0">
                                                <AvatarImage src={msg.avatarUrl} alt={msg.sender} className="object-cover" />
                                                <AvatarFallback
                                                    className="text-primary-foreground text-xs font-bold"
                                                    style={{ backgroundColor: msg.color || "hsl(var(--primary))" }}
                                                >
                                                    {msg.sender[0]}
                                                </AvatarFallback>
                                            </Avatar>

                                            <div
                                                className={`p-3 rounded-2xl shadow-sm text-sm text-white ${msg.sender === userName
                                                    ? "rounded-tr-none"
                                                    : "rounded-tl-none"
                                                    }`}
                                                style={{ backgroundColor: msg.color || "hsl(var(--primary))" }}
                                            >
                                                {msg.sender !== userName && (
                                                    <p className="text-[10px] opacity-80 mb-1 font-bold">{msg.sender}</p>
                                                )}
                                                <div className="break-all whitespace-pre-wrap">
                                                    {msg.text.startsWith("data:image") ? (
                                                        <img src={msg.text} alt="Uploaded content" className="max-w-[200px] rounded-lg border my-1" />
                                                    ) : (
                                                        msg.text.split(" ").map((part, i) => {
                                                            if (part.match(/^(http|https):\/\/[^ "]+$/)) {
                                                                const isImage = part.match(/\.(jpeg|jpg|gif|png|webp)($|\?)/i);
                                                                if (isImage) {
                                                                    return (
                                                                        <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="block mt-1 mb-1">
                                                                            <img src={part} alt="Shared content" className="max-w-[200px] rounded-lg border my-1 opacity-90 transition-opacity hover:opacity-100" />
                                                                        </a>
                                                                    );
                                                                }
                                                                return (
                                                                    <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="underline hover:opacity-80 break-all">
                                                                        {part}{" "}
                                                                    </a>
                                                                );
                                                            }
                                                            return part + " ";
                                                        })
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            ))}
                            <div ref={scrollRef} />
                        </div>
                    </ScrollArea>
                </CardContent>
                <CardFooter className="p-4 bg-background border-t">
                    <form onSubmit={sendMessage} className="flex w-full gap-2 items-center">
                        <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            ref={fileInputRef}
                            onChange={handleFileUpload}
                        />
                        <Button type="button" variant="ghost" size="icon" onClick={triggerFileUpload}>
                            <Paperclip className="w-4 h-4 text-muted-foreground" />
                        </Button>
                        <Input
                            value={inputMessage}
                            onChange={(e) => setInputMessage(e.target.value)}
                            placeholder="Type your message..."
                            className="flex-1 focus-visible:ring-primary"
                        />
                        <Button type="submit" size="icon" disabled={!inputMessage.trim()}>
                            <Send className="w-4 h-4" />
                        </Button>
                    </form>
                </CardFooter>
            </Card>

            <div className="text-center mt-4 text-xs text-muted-foreground">
                Logged in as <span className="font-semibold">{userName}</span>
            </div>
        </div>
    );
}
