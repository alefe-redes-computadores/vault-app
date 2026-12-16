"use client";

import { useState, useRef, useEffect, useLayoutEffect, useMemo } from "react";
import {useLiveQuery} from "dexie-react-hooks";
import { Input } from "@/components/ui/Input";
import type {Person} from "@/lib/types";
import {prepareGalleryUpload,countPendingGalleryUploads,type GalleryUploadRef} from "@/lib/health-documents/gallery-upload-journal";
import { motion, AnimatePresence } from "framer-motion";
import { 
  X, UploadCloud, FileText, Image as ImageIcon, 
  Loader2, User, FolderHeart, FileWarning 
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { usePersons } from "@/hooks/usePersons";
import { db, safeAddDocument, safeAddAnexoClinico } from "@/lib/db";
import { useToast } from "@/components/ToastProvider";
import { uploadGalleryAttachment } from "@/lib/supabase/storage";
import { getLocalFirstAuthUser } from "@/lib/supabase/local-auth";
import { compressImage, generateThumbnail } from "@/lib/imageCompression";
import { useModalGuard } from "@/hooks/useModalGuard";
import {useSimilarDocumentReview} from "@/hooks/useSimilarDocumentReview";
import {SimilarDocumentReviewSheet} from "@/components/documents/SimilarDocumentReviewSheet";
import {DocumentReviewCancelled,DOCUMENT_REVIEW_CHANGED,clinicalGalleryFileKind} from "@/lib/health-documents/similar-document-review";

interface UploadGaleriaModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export function UploadGaleriaModal({ isOpen, onClose, onSuccess }: UploadGaleriaModalProps) {
  const { user } = useAuth();
  const persons = usePersons().filter((person):person is Person & {id:string}=>Boolean(user?.id)&&person.user_id===user?.id&&typeof person.id==="string"&&person.id.trim().length>0);
  const { showToast } = useToast();
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  
  const [file, setFile] = useState<File | null>(null);
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  
  const [personId, setPersonId] = useState<string>("");
  const [categoria, setCategoria] = useState<"pessoal" | "saude">("saude");
  const [titulo, setTitulo] = useState("");
  
  const [isUploading, setIsUploading] = useState(false);
  const pendingScope=useMemo(()=>isOpen&&user?.id&&personId?{userId:user.id,personId,folder:categoria}:null,[isOpen,user?.id,personId,categoria]);
  const pendingResult=useLiveQuery(async()=>{
    if(!pendingScope)return null;
    try{return {scope:pendingScope,count:await countPendingGalleryUploads(pendingScope,pendingScope.folder)};}
    catch{return {scope:pendingScope,count:null};}
  },[pendingScope]);
  const pendingCount=pendingScope&&pendingResult?.scope===pendingScope?pendingResult.count:undefined;
  const similarity=useSimilarDocumentReview(user?.id,isOpen?personId:null);
  const uploadLock = useRef(false);
  const uploadAttempt=useRef<{owner:string;person:string;folder:"pessoal"|"saude";file:File;thumbnail:File|null;id:string;journal:GalleryUploadRef;url?:string;thumbnailUrl?:string}|null>(null);
  const fileSelection = useRef(0);

  // Limpeza de memória (Evita vazamento do createObjectURL)
  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const resetState = () => {
    uploadAttempt.current=null;
    fileSelection.current++;
    if(fileInputRef.current)fileInputRef.current.value="";
    setFile(null);
    setThumbnailFile(null);
    if (preview) URL.revokeObjectURL(preview);
    setPreview(null);
    setPersonId("");
    setCategoria("saude");
    setTitulo("");
  };

  // A previous account's selected bytes and title must never become the next
  // account's draft. Also invalidate pending file compression on external close.
  useLayoutEffect(()=>{
    uploadAttempt.current=null;
    fileSelection.current++;
    if(fileInputRef.current)fileInputRef.current.value="";
    setFile(null);setThumbnailFile(null);setPreview(null);
    setPersonId("");setCategoria("saude");setTitulo("");
  },[user?.id,isOpen]);

  const handleClose = () => {
    if (uploadLock.current || isUploading) return;
    resetState();
    onClose();
  };

  useModalGuard({ open: isOpen, dialogRef, onClose: handleClose, canDismiss: !isUploading });

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile || uploadLock.current) return;
    const selection=++fileSelection.current;
    uploadAttempt.current=null;
    setFile(null);
    setThumbnailFile(null);
    setPreview(null);

    try {
      const isImage = selectedFile.type.startsWith("image/");
      
      // Se for imagem, faz dupla compressão (Alta para visualização, Baixa para Grid)
      const finalFile = await compressImage(selectedFile, 1600, 0.8);
      const thumbFile = isImage ? await generateThumbnail(selectedFile) : null;
      
      if(selection!==fileSelection.current)return;
      setFile(finalFile);
      setThumbnailFile(thumbFile);
      
      if (isImage) {
        if (preview) URL.revokeObjectURL(preview); // Limpa o anterior
        setPreview(URL.createObjectURL(finalFile));
      } else {
        setPreview(null);
      }
    } catch (error) {
      if(selection!==fileSelection.current)return;
      setFile(selectedFile);
      setThumbnailFile(null);
      if (selectedFile.type.startsWith("image/")) {
        setPreview(URL.createObjectURL(selectedFile));
      }
    }
  };

  const handleUpload = async () => {
    if(uploadLock.current)return;
    if (!user?.id || !file || !personId || !titulo.trim()) {
      showToast("Preencha todos os campos obrigatórios", "error");
      return;
    }

    const selection=fileSelection.current;
    const assertCurrent=()=>{if(selection!==fileSelection.current)throw new DocumentReviewCancelled();};
    uploadLock.current=true;
    setIsUploading(true);

    try {
      const isImage = file.type.startsWith("image/");
      const assertScope=async()=>{
        assertCurrent();
        const [{data,error},person]=await Promise.all([getLocalFirstAuthUser(),db.persons.get(personId)]);
        assertCurrent();
        if(error||data.user?.id!==user.id||person?.user_id!==user.id)
          throw Error('Conta ou pessoa alterada durante o envio.');
      };
      await assertScope();
      const kind=clinicalGalleryFileKind(file.name,file.type);
      if(categoria==="saude"&&!kind)throw Error("Formato de arquivo não reconhecido.");
      const reviewed=await similarity.review(categoria==="pessoal"
        ?{category_id:"pessoal",type:"outro",title:titulo.trim(),metadata:{},attachments:[{name:file.name}]}
        :{category_id:"saude",type:"outro",title:titulo.trim(),metadata:{},clinicalGalleryFileKind:kind!});
      reviewed?.assertCurrent();
      await assertScope();
      let attempt=uploadAttempt.current;
      if(!attempt||attempt.owner!==user.id||attempt.person!==personId||attempt.folder!==categoria||attempt.file!==file||attempt.thumbnail!==thumbnailFile){
        const journal=await prepareGalleryUpload({userId:user.id,personId},categoria,file,assertCurrent);
        await assertScope();
        attempt={owner:user.id,person:personId,folder:categoria,file,thumbnail:thumbnailFile,id:journal.id,journal};
        uploadAttempt.current=attempt;
      }
      if(!attempt.url){
        const primary=await uploadGalleryAttachment(user.id,file,categoria,attempt.id);
        if(primary.error||!primary.url)throw Error('Envio não confirmado.');
        attempt.url=primary.url;
      }
      const publicUrl=attempt.url;
      if(isImage&&thumbnailFile&&!attempt.thumbnailUrl){
        const thumbnail=await uploadGalleryAttachment(user.id,thumbnailFile,categoria,attempt.id,true);
        if(!thumbnail.error&&thumbnail.url)attempt.thumbnailUrl=thumbnail.url;
      }
      const thumbnailPublicUrl=attempt.thumbnailUrl;
      await assertScope();

      reviewed?.assertCurrent();
      // 3. Roteamento Inteligente no Dexie (Salvando Original + Thumbnail)
      if (categoria === "pessoal") {
        await safeAddDocument({
          user_id: user.id,
          person_id: personId,
          category_id: "pessoal",
          type: "outro", 
          title: titulo.trim(),
          metadata: {},
          attachments: [{
            id: attempt.id,
            name: file.name,
            url: publicUrl,
            thumbnail_url: thumbnailPublicUrl, // Amarrado com o novo Type!
            type: file.type.includes("pdf") ? "pdf" : "image",
            uploaded_at: new Date().toISOString()
          }],
          is_favorite: false
        },reviewed?.approval,attempt.journal);
      } else {
        await safeAddAnexoClinico({
          user_id: user.id,
          person_id: personId,
          tipo: titulo.trim(),
          nome: titulo.trim(), // Existing remote writer requires titulo/nome; preserve legacy tipo.
          url: publicUrl,
          thumbnail_url: thumbnailPublicUrl, // Amarrado no banco de saúde!
          tags: ["Upload Expresso"],
        },reviewed?.approval,attempt.journal);
      }

      // A durable write remains valid if the form is closed or the account changes.
      // Do not show its completion or reset the next account's form.
      if(selection!==fileSelection.current)return;
      showToast("Arquivo salvo com sucesso!", "success");
      if (onSuccess) onSuccess();
      // O envio ainda está marcado como ativo nesta renderização; handleClose
      // rejeita fechamento manual durante upload. O sucesso autoriza fechar.
      resetState();
      onClose();

    } catch (error) {
      if(selection===fileSelection.current&&!(error instanceof DocumentReviewCancelled))showToast(error instanceof Error&&error.message===DOCUMENT_REVIEW_CHANGED?DOCUMENT_REVIEW_CHANGED:"Não foi possível confirmar o envio. Tente novamente com o mesmo arquivo e pessoa.", "error");
    } finally {
      uploadLock.current=false;
      setIsUploading(false);
    }
  };

  return (<>
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-void/80 p-4 backdrop-blur-sm">
          <motion.div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Adicionar à Galeria"
            initial={{ opacity: 0, y: 100, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 100, scale: 0.95 }}
            transition={{ type: "spring", damping: 25, stiffness: 30 }}
            className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-[32px] border border-surface-border bg-surface shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-surface-border/50 bg-surface-raised/30 px-6 py-4">
              <h2 className="font-display text-lg font-bold text-ink-primary">
                Adicionar à Galeria
              </h2>
              <button
                type="button"
                onClick={handleClose}
                disabled={isUploading}
                aria-label="Fechar envio à Galeria"
                className="rounded-full bg-surface-border/50 p-2 text-ink-muted transition-colors hover:bg-coral/20 hover:text-coral disabled:opacity-50"
              >
                <X size={18} />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-6 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              
              {!file ? (
                <button type="button"
                  disabled={isUploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="flex w-full cursor-pointer flex-col items-center justify-center gap-3 rounded-[24px] border-2 border-dashed border-ice/30 bg-ice/5 py-10 transition-all hover:bg-ice/10 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice"
                >
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-ice/20 text-ice">
                    <UploadCloud size={28} />
                  </div>
                  <div className="text-center">
                    <p className="text-sm font-semibold text-ink-primary">Toque para selecionar</p>
                    <p className="text-xs text-ink-muted mt-1">Fotos ou PDFs</p>
                  </div>
                </button>
              ) : (
                <div className="relative overflow-hidden rounded-[24px] border border-surface-border/50 bg-surface-raised p-2">
                  {preview ? (
                    <img src={preview} alt="Prévia do arquivo selecionado" className="h-40 w-full rounded-[18px] object-cover" />
                  ) : (
                    <div className="flex h-40 w-full flex-col items-center justify-center rounded-[18px] bg-void/50">
                      <FileText size={40} className="text-ice opacity-80" />
                      <p className="mt-3 text-sm font-medium text-ink-muted truncate max-w-[200px]">{file.name}</p>
                    </div>
                  )}
                  <button type="button" disabled={isUploading} aria-label="Remover arquivo selecionado"
                    onClick={() => { if(uploadLock.current)return; uploadAttempt.current=null; fileSelection.current++; if(fileInputRef.current)fileInputRef.current.value=""; setFile(null); setThumbnailFile(null); setPreview(null); }}
                    className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-void/80 text-white backdrop-blur-md"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleFileSelect} 
                accept="image/*,application/pdf" 
                className="hidden" 
              />

              {file && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
                  
                  <div>
                    <label className="mb-2 block text-sm font-medium text-ink-primary">
                      A quem pertence?
                    </label>
                    <div role="group" aria-label="A quem pertence?" className="flex gap-2 overflow-x-auto pb-2 custom-scrollbar">
                      {persons.map((p) => (
                        <button
                          key={p.id}
                          type="button" aria-pressed={personId===p.id}
                          disabled={isUploading}
                          onClick={() => {if(!uploadLock.current)setPersonId(p.id);}}
                          className={`flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 transition-all ${
                            personId === p.id ? "border-ice bg-ice/15 text-ice" : "border-surface-border/50 bg-surface-raised text-ink-muted"
                          }`}
                        >
                          <User size={14} />
                          <span className="text-sm font-medium">{p.name.split(' ')[0]}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-ink-primary">
                      O que é este arquivo?
                    </label>
                    <div role="group" aria-label="O que é este arquivo?" className="grid grid-cols-2 gap-3">
                      <button type="button" aria-pressed={categoria==="saude"}
                        disabled={isUploading}
                        onClick={() => {if(!uploadLock.current)setCategoria("saude");}}
                        className={`flex flex-col items-center justify-center gap-2 rounded-2xl border p-4 transition-all ${
                          categoria === "saude" ? "border-emerald-400 bg-emerald-400/10 text-emerald-400" : "border-surface-border/50 bg-surface-raised text-ink-muted"
                        }`}
                      >
                        <FolderHeart size={24} />
                        <span className="text-xs font-semibold text-center">Exame / Laudo<br/>Receita</span>
                      </button>
                      <button type="button" aria-pressed={categoria==="pessoal"}
                        disabled={isUploading}
                        onClick={() => {if(!uploadLock.current)setCategoria("pessoal");}}
                        className={`flex flex-col items-center justify-center gap-2 rounded-2xl border p-4 transition-all ${
                          categoria === "pessoal" ? "border-ice bg-ice/10 text-ice" : "border-surface-border/50 bg-surface-raised text-ink-muted"
                        }`}
                      >
                        <FileWarning size={24} />
                        <span className="text-xs font-semibold text-center">Documento<br/>Pessoal (RG, etc)</span>
                      </button>
                    </div>
                  </div>

                  {!isUploading&&typeof pendingCount==="number"&&pendingCount>0&&(
                    <p className="rounded-xl border border-surface-border/50 bg-surface-raised px-3 py-2.5 text-xs leading-relaxed text-ink-muted">
                      {pendingCount===1?"Há um envio não concluído":"Há "+pendingCount+" envios não concluídos"} para esta pessoa e categoria. Para retomar, selecione o mesmo arquivo e salve novamente.
                    </p>
                  )}
                  <div>
                    <Input label="Dê um título curto" required
                      type="text"
                      placeholder={categoria === "saude" ? "Ex: Raio-X do Joelho" : "Ex: CNH Atualizada"}
                      value={titulo}
                      disabled={isUploading}
                      onChange={(e) => {if(!uploadLock.current)setTitulo(e.target.value);}}
                      className="w-full rounded-2xl border border-surface-border/50 bg-surface-raised px-4 py-3.5 text-sm text-ink-primary outline-none focus:border-ice"
                    />
                  </div>

                </motion.div>
              )}
            </div>

            <div className="border-t border-surface-border/50 bg-surface-raised/30 p-4">
              <button type="button" aria-busy={isUploading}
                onClick={handleUpload}
                disabled={isUploading || !file || !personId || !titulo.trim()}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-ice py-3.5 text-sm font-bold text-void transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isUploading ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    {similarity.candidates.length?"Aguardando conferência…":"Salvando arquivo…"}
                  </>
                ) : (
                  <>
                    <UploadCloud size={18} />
                    Salvar na Galeria
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
    <SimilarDocumentReviewSheet candidates={similarity.candidates} onDecision={similarity.decide}/>
  </>);
}
